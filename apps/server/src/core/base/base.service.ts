import { randomUUID } from 'crypto';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { generateJitteredKeyBetween } from 'fractional-indexing-jittered';
import { KyselyDB, KyselyTransaction } from '@docmost/db/types/kysely.types';
import { Json } from '@docmost/db/types/db';
import {
  BaseProperty,
  BaseRow,
  BaseView,
  Page,
  User,
  Workspace,
} from '@docmost/db/types/entity.types';
import {
  BaseRepo,
  BaseItemKind,
  BaseUser,
} from '@docmost/db/repos/base/base.repo';
import { PageRepo } from '@docmost/db/repos/page/page.repo';
import { executeTx } from '@docmost/db/utils';
import {
  generateBaseChoiceId,
  generateBasePropertyId,
  generateBaseViewShareKey,
} from '../../common/helpers/nanoid.utils';
import { PageService } from '../page/services/page.service';
import { PageAccessService } from '../page/page-access/page-access.service';
import {
  BasePropertyType,
  BaseViewType,
  defaultViewName,
  isReadOnlyPropertyType,
  MAX_LINKS,
  normalizeName,
  PUBLIC_FORM_TYPES,
  sanitizeCells,
  sanitizeTypeOptions,
  uniqueName,
} from './base.types';
import {
  BaseIdDto,
  CreateBaseDto,
  CreatePropertyDto,
  CreateRowDto,
  CreateViewDto,
  DeleteRowsDto,
  PropertyIdDto,
  PublicFormDto,
  ReorderDto,
  ShareIdDto,
  SubmitFormDto,
  UpdatePropertyDto,
  UpdateRowDto,
  UpdateRowsDto,
  UpdateViewDto,
  ViewIdDto,
} from './dto/base.dto';

const MAX_CONFIG_LENGTH = 200_000;
/** How many rows a relation field may list in the info of a base. */
const MAX_RELATION_ROWS = 2_000;
/** How many answers one address may send a shared form in the window. */
const FORM_RATE_LIMIT = 20;
const FORM_RATE_WINDOW_MS = 10 * 60 * 1000;

const formSubmissions = new Map<string, number[]>();

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const asIds = (value: unknown): string[] => {
  const list = Array.isArray(value) ? value : value ? [value] : [];
  return list.filter((id): id is string => typeof id === 'string' && !!id);
};

const cellsOf = (row: BaseRow): Record<string, unknown> =>
  isPlainObject(row.cells) ? row.cells : {};

const optionsOf = (property: BaseProperty): Record<string, unknown> =>
  isPlainObject(property.typeOptions) ? property.typeOptions : {};

interface DefaultProperty {
  name: string;
  type: string;
  typeOptions?: Record<string, unknown>;
}

const DEFAULT_PROPERTIES: Record<'zh' | 'en', DefaultProperty[]> = {
  zh: [
    { name: '标题', type: BasePropertyType.Text },
    {
      name: '状态',
      type: BasePropertyType.Select,
      typeOptions: {
        choices: [
          { id: generateBaseChoiceId(), name: '未开始', color: 'gray' },
          { id: generateBaseChoiceId(), name: '进行中', color: 'blue' },
          { id: generateBaseChoiceId(), name: '已完成', color: 'green' },
        ],
      },
    },
    { name: '负责人', type: BasePropertyType.Text },
    { name: '截止日期', type: BasePropertyType.Date },
  ],
  en: [
    { name: 'Title', type: BasePropertyType.Text },
    {
      name: 'Status',
      type: BasePropertyType.Select,
      typeOptions: {
        choices: [
          { id: generateBaseChoiceId(), name: 'Not started', color: 'gray' },
          { id: generateBaseChoiceId(), name: 'In progress', color: 'blue' },
          { id: generateBaseChoiceId(), name: 'Done', color: 'green' },
        ],
      },
    },
    { name: 'Assignee', type: BasePropertyType.Text },
    { name: 'Due date', type: BasePropertyType.Date },
  ],
};

@Injectable()
export class BaseService {
  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly baseRepo: BaseRepo,
    private readonly pageRepo: PageRepo,
    private readonly pageService: PageService,
    private readonly pageAccessService: PageAccessService,
  ) {}

  // ───────────────────────────── helpers ─────────────────────────────

  /** The base's page, after checking that the user may read or edit it. */
  private async getBasePage(
    pageId: string,
    user: User,
    edit: boolean,
  ): Promise<Page> {
    const page = await this.pageRepo.findById(pageId);
    if (!page || page.deletedAt) {
      throw new NotFoundException('Base not found');
    }
    if (!page.isBase) {
      throw new BadRequestException('Page is not a base');
    }
    if (edit) {
      await this.pageAccessService.validateCanEdit(page, user);
    } else {
      await this.pageAccessService.validateCanView(page, user);
    }
    return page;
  }

  private async getPropertiesForEdit(pageId: string, user: User) {
    const page = await this.getBasePage(pageId, user, true);
    const properties = await this.baseRepo.getProperties(page.id);
    return { page, properties };
  }

  /**
   * Where an item goes: next to `targetId` (`before` or `after`), or at the
   * end when there is no target. An item that is already where it is asked to
   * be keeps its position.
   */
  private async positionFor(
    kind: BaseItemKind,
    pageId: string,
    id: string | null,
    targetId: string | undefined,
    placement: 'before' | 'after' = 'after',
    trx?: KyselyTransaction,
  ): Promise<string> {
    const items = await this.baseRepo.getPositions(kind, pageId, trx);
    const current = id ? items.find((item) => item.id === id) : undefined;
    if (id && !current) {
      throw new NotFoundException('Item not found');
    }

    if (!targetId) {
      const last = items[items.length - 1];
      if (current && last && current.id === last.id) return current.position;
      return generateJitteredKeyBetween(last?.position ?? null, null);
    }

    const index = items.findIndex((item) => item.id === targetId);
    if (index < 0) {
      throw new NotFoundException('Target not found');
    }
    const target = items[index];
    if (current && current.id === target.id) return current.position;

    if (placement === 'before') {
      const prev = items[index - 1];
      if (current && prev && prev.id === current.id) return current.position;
      return generateJitteredKeyBetween(prev?.position ?? null, target.position);
    }

    const next = items[index + 1];
    if (current && next && next.id === current.id) return current.position;
    return generateJitteredKeyBetween(target.position, next?.position ?? null);
  }

  private rethrowDuplicateName(err: unknown): never {
    if ((err as { code?: string })?.code === '23505') {
      throw new BadRequestException('A field with this name already exists');
    }
    throw err;
  }

  private sanitizeConfig(config: unknown): Record<string, unknown> {
    if (config === null || config === undefined) return {};
    if (typeof config !== 'object' || Array.isArray(config)) {
      throw new BadRequestException('Invalid view configuration');
    }
    if (JSON.stringify(config).length > MAX_CONFIG_LENGTH) {
      throw new BadRequestException('View configuration is too large');
    }
    return config as Record<string, unknown>;
  }

  // ───────────────────────────── base ─────────────────────────────

  async createBase(
    dto: CreateBaseDto,
    user: User,
    workspace: Workspace,
  ): Promise<{ id: string; slugId: string; spaceId: string; title: string }> {
    let spaceId = dto.spaceId;

    if (dto.parentPageId) {
      const parent = await this.pageRepo.findById(dto.parentPageId);
      if (
        !parent ||
        parent.deletedAt ||
        (spaceId && parent.spaceId !== spaceId)
      ) {
        throw new NotFoundException('Parent page not found');
      }
      await this.pageAccessService.validateCanEdit(parent, user);
      spaceId = parent.spaceId;
    } else {
      if (!spaceId) {
        throw new BadRequestException('spaceId or parentPageId is required');
      }
      await this.pageAccessService.validateCanCreate(spaceId, user);
    }

    const targetSpaceId = spaceId;
    const zh = (dto.locale ?? '').toLowerCase().startsWith('zh');
    const title =
      dto.title?.trim() || (zh ? '未命名多维表格' : 'Untitled base');

    return executeTx(this.db, async (trx) => {
      const page = await this.pageService.create(
        user.id,
        workspace.id,
        { title, spaceId: targetSpaceId, parentPageId: dto.parentPageId },
        trx,
        true,
      );

      await this.seedBase(page, user, workspace, zh, trx, dto.viewType);

      return {
        id: page.id,
        slugId: page.slugId,
        spaceId: page.spaceId,
        title: page.title,
      };
    });
  }

  /** The fields, the first view and one empty record a new base starts with. */
  private async seedBase(
    page: Page,
    user: User,
    workspace: Workspace,
    zh: boolean,
    trx: KyselyTransaction,
    viewType: string = BaseViewType.Table,
  ): Promise<void> {
    let position: string | null = null;
    const defaults = DEFAULT_PROPERTIES[zh ? 'zh' : 'en'];
    for (const [index, property] of defaults.entries()) {
      position = generateJitteredKeyBetween(position, null);
      await this.baseRepo.insertProperty(
        {
          id: generateBasePropertyId(),
          pageId: page.id,
          name: property.name,
          type: property.type,
          position,
          typeOptions: (property.typeOptions ?? null) as Json,
          isPrimary: index === 0,
          workspaceId: workspace.id,
        },
        trx,
      );
    }

    await this.baseRepo.insertView(
      {
        pageId: page.id,
        name: defaultViewName(viewType, zh),
        type: viewType,
        position: generateJitteredKeyBetween(null, null),
        config: {},
        workspaceId: workspace.id,
        creatorId: user.id,
      },
      trx,
    );

    await this.baseRepo.insertRow(
      {
        pageId: page.id,
        cells: {},
        position: generateJitteredKeyBetween(null, null),
        creatorId: user.id,
        lastUpdatedById: user.id,
        workspaceId: workspace.id,
      },
      trx,
    );
  }

  /** Turns an empty page into a base, keeping the page and its place. */
  async convertPageToBase(
    dto: BaseIdDto,
    user: User,
    workspace: Workspace,
  ): Promise<{ id: string; slugId: string }> {
    const page = await this.pageRepo.findById(dto.pageId, {
      includeTextContent: true,
    });
    if (!page || page.deletedAt) {
      throw new NotFoundException('Page not found');
    }
    if (page.isBase) {
      return { id: page.id, slugId: page.slugId };
    }
    await this.pageAccessService.validateCanEdit(page, user);
    if (page.textContent?.trim()) {
      throw new BadRequestException('Only an empty page can be turned into a base');
    }

    const zh = (dto.locale ?? '').toLowerCase().startsWith('zh');
    await executeTx(this.db, async (trx) => {
      await trx
        .updateTable('pages')
        .set({ isBase: true, updatedAt: new Date() })
        .where('id', '=', page.id)
        .execute();
      await this.seedBase(page, user, workspace, zh, trx, dto.viewType);
    });
    return { id: page.id, slugId: page.slugId };
  }

  async getInfo(pageId: string, user: User) {
    const page = await this.pageRepo.findById(pageId);
    if (!page || page.deletedAt) {
      throw new NotFoundException('Base not found');
    }
    if (!page.isBase) {
      throw new BadRequestException('Page is not a base');
    }

    const { canEdit, hasRestriction } =
      await this.pageAccessService.validateCanViewWithPermissions(page, user);

    const [properties, rows, views] = await Promise.all([
      this.baseRepo.getProperties(page.id),
      this.baseRepo.getRows(page.id),
      this.baseRepo.getViews(page.id),
    ]);

    const [users, relations] = await Promise.all([
      this.collectUsers(page, properties, rows),
      this.collectRelations(properties, user),
    ]);

    return {
      page: {
        id: page.id,
        slugId: page.slugId,
        title: page.title,
        icon: page.icon,
        spaceId: page.spaceId,
        parentPageId: page.parentPageId,
      },
      properties,
      rows,
      views,
      users,
      relations,
      permissions: { canEdit, hasRestriction },
    };
  }

  /** The people the records of a base name, as much as a record may show. */
  private async collectUsers(
    page: Page,
    properties: BaseProperty[],
    rows: BaseRow[],
  ): Promise<BaseUser[]> {
    const personFields = properties
      .filter((property) => property.type === BasePropertyType.Person)
      .map((property) => property.id);
    const ids = new Set<string>();
    for (const row of rows) {
      if (row.creatorId) ids.add(row.creatorId);
      if (row.lastUpdatedById) ids.add(row.lastUpdatedById);
      const cells = cellsOf(row);
      for (const fieldId of personFields) {
        for (const id of asIds(cells[fieldId])) ids.add(id);
      }
    }
    return this.baseRepo.getUsers([...ids], page.workspaceId);
  }

  /**
   * For each relation field, the records of the base it points at with their
   * titles. A base the user cannot open lists nothing.
   */
  private async collectRelations(
    properties: BaseProperty[],
    user: User,
  ): Promise<
    Record<
      string,
      { baseId: string; baseTitle: string; rows: Array<{ id: string; title: string }> }
    >
  > {
    const result: Record<
      string,
      { baseId: string; baseTitle: string; rows: Array<{ id: string; title: string }> }
    > = {};

    for (const property of properties) {
      if (property.type !== BasePropertyType.Relation) continue;
      const baseId = String(optionsOf(property).baseId ?? '');
      const empty = { baseId, baseTitle: '', rows: [] };
      const target = baseId ? await this.pageRepo.findById(baseId) : undefined;
      if (!target || target.deletedAt || !target.isBase) {
        result[property.id] = empty;
        continue;
      }
      try {
        await this.pageAccessService.validateCanView(target, user);
      } catch {
        result[property.id] = empty;
        continue;
      }
      const [targetProperties, targetRows] = await Promise.all([
        this.baseRepo.getProperties(target.id),
        this.baseRepo.getRows(target.id),
      ]);
      const primary =
        targetProperties.find((entry) => entry.isPrimary) ??
        targetProperties[0];
      result[property.id] = {
        baseId: target.id,
        baseTitle: target.title ?? '',
        rows: targetRows.slice(0, MAX_RELATION_ROWS).map((row) => {
          const value = primary ? cellsOf(row)[primary.id] : undefined;
          const title = typeof value === 'string' ? value : '';
          return { id: row.id, title };
        }),
      };
    }
    return result;
  }

  // ───────────────────────────── fields ─────────────────────────────

  async createProperty(
    dto: CreatePropertyDto,
    user: User,
    workspace: Workspace,
  ) {
    const page = await this.getBasePage(dto.pageId, user, true);
    const position = await this.positionFor(
      'property',
      page.id,
      null,
      dto.targetId,
      dto.position,
    );

    // A relation points at a base the user has to be able to open.
    const relation =
      dto.type === BasePropertyType.Relation
        ? await this.relationOptions(dto.typeOptions, user)
        : null;

    return executeTx(this.db, async (trx) => {
      try {
        const property = await this.baseRepo.insertProperty(
          {
            id: generateBasePropertyId(),
            pageId: page.id,
            name: normalizeName(dto.name),
            type: dto.type,
            position,
            typeOptions: sanitizeTypeOptions(dto.type, relation ?? dto.typeOptions) as Json,
            workspaceId: workspace.id,
          },
          trx,
        );
        if (property && relation?.twoWay) {
          await this.createRelationMirror(trx, property, workspace.id);
          return (await this.baseRepo.findProperty(property.id, trx)) ?? property;
        }
        return property;
      } catch (err) {
        this.rethrowDuplicateName(err);
      }
    });
  }

  async updateProperty(dto: UpdatePropertyDto, user: User) {
    const { page, properties } = await this.getPropertiesForEdit(
      dto.pageId,
      user,
    );
    const property = properties.find((item) => item.id === dto.propertyId);
    if (!property) {
      throw new NotFoundException('Field not found');
    }

    const patch: Record<string, unknown> = {};
    if (dto.name !== undefined) patch.name = normalizeName(dto.name);

    const wasRelation = property.type === BasePropertyType.Relation;
    const becomesRelation = dto.type === BasePropertyType.Relation && !wasRelation;
    // A relation keeps what it points at; only "one or many" can change.
    const relationPatch = wasRelation
      ? {
          ...optionsOf(property),
          multiple: isPlainObject(dto.typeOptions)
            ? dto.typeOptions.multiple !== false
            : optionsOf(property).multiple !== false,
        }
      : null;
    const relation = becomesRelation
      ? await this.relationOptions(dto.typeOptions, user)
      : null;

    if (dto.type !== undefined || dto.typeOptions !== undefined) {
      const type = dto.type ?? property.type;
      patch.type = type;
      const nextOptions =
        relation ??
        (relationPatch && type === BasePropertyType.Relation
          ? relationPatch
          : dto.typeOptions !== undefined
            ? dto.typeOptions
            : property.typeOptions);
      patch.typeOptions = sanitizeTypeOptions(type, nextOptions);
    }

    if (!Object.keys(patch).length && !(dto.isPrimary && !property.isPrimary)) {
      return property;
    }

    return executeTx(this.db, async (trx) => {
      if (wasRelation && dto.type !== undefined && dto.type !== BasePropertyType.Relation) {
        await this.removeRelation(trx, property);
      }
      if (dto.isPrimary && !property.isPrimary) {
        await this.baseRepo.setPrimaryProperty(page.id, property.id, trx);
      }
      if (!Object.keys(patch).length) return property;

      try {
        const updated = await this.baseRepo.updateProperty(
          page.id,
          property.id,
          patch,
          trx,
        );
        if (!updated) throw new NotFoundException('Field not found');

        // Values of the old type mean nothing to a relation, a formula or a
        // field the server fills in.
        if (becomesRelation || isReadOnlyPropertyType(updated.type)) {
          await this.baseRepo.removeCellKey(page.id, property.id, trx);
        }
        if (relation?.twoWay) {
          await this.createRelationMirror(trx, updated, page.workspaceId);
          return (await this.baseRepo.findProperty(property.id, trx)) ?? updated;
        }
        return updated;
      } catch (err) {
        this.rethrowDuplicateName(err);
      }
    });
  }

  async deleteProperty(dto: PropertyIdDto, user: User) {
    const { page, properties } = await this.getPropertiesForEdit(
      dto.pageId,
      user,
    );
    const property = properties.find((item) => item.id === dto.propertyId);
    if (!property) {
      throw new NotFoundException('Field not found');
    }
    if (property.isPrimary) {
      throw new BadRequestException('The primary field cannot be deleted');
    }

    return executeTx(this.db, async (trx) => {
      if (property.type === BasePropertyType.Relation) {
        await this.removeRelation(trx, property);
      }
      await this.baseRepo.softDeleteProperty(page.id, property.id, trx);
      await this.baseRepo.removeCellKey(page.id, property.id, trx);
      return { id: property.id };
    });
  }

  // ───────────────────────────── relations ─────────────────────────────

  /** What a new relation field points at, after checking the user may. */
  private async relationOptions(
    raw: unknown,
    user: User,
  ): Promise<Record<string, unknown>> {
    const input = isPlainObject(raw) ? raw : {};
    const baseId = typeof input.baseId === 'string' ? input.baseId : '';
    const target = baseId ? await this.pageRepo.findById(baseId) : undefined;
    if (!target || target.deletedAt || !target.isBase) {
      throw new BadRequestException('The target base was not found');
    }
    await this.pageAccessService.validateCanView(target, user);
    if (input.twoWay === true) {
      // The mirror lives in the target base, so it has to be editable too.
      await this.pageAccessService.validateCanEdit(target, user);
    }
    return {
      relationId: randomUUID(),
      baseId,
      multiple: input.multiple !== false,
      twoWay: input.twoWay === true,
    };
  }

  /** The field in the other base that shows a two-way relation from its side. */
  private async createRelationMirror(
    trx: KyselyTransaction,
    origin: BaseProperty,
    workspaceId: string,
  ): Promise<void> {
    const options = optionsOf(origin);
    const targetId = String(options.baseId ?? '');
    const targetProperties = await this.baseRepo.getProperties(targetId, trx);
    const last = targetProperties[targetProperties.length - 1];
    const mirror = await this.baseRepo.insertProperty(
      {
        id: generateBasePropertyId(),
        pageId: targetId,
        name: uniqueName(
          origin.name,
          targetProperties.map((property) => property.name),
        ),
        type: BasePropertyType.Relation,
        position: generateJitteredKeyBetween(last?.position ?? null, null),
        typeOptions: {
          relationId: options.relationId,
          baseId: origin.pageId,
          multiple: true,
          twoWay: true,
          mirrorOf: origin.id,
        } as Json,
        workspaceId,
      },
      trx,
    );
    if (mirror) {
      await this.baseRepo.updateProperty(
        origin.pageId,
        origin.id,
        { typeOptions: { ...options, mirrorPropertyId: mirror.id } as Json },
        trx,
      );
    }
  }

  /** Drops a relation field's links and the values on both sides of them. */
  private async removeRelation(
    trx: KyselyTransaction,
    property: BaseProperty,
  ): Promise<void> {
    const relationId = String(optionsOf(property).relationId ?? '');
    if (!relationId) return;
    await this.baseRepo.deleteRelationLinks(relationId, trx);
    const related = await this.baseRepo.findRelationProperties(relationId, trx);
    for (const entry of related) {
      await this.baseRepo.removeCellKey(entry.pageId, entry.id, trx);
    }
    const origin = related.find((entry) => !optionsOf(entry).mirrorOf);
    const mirror = related.find((entry) => !!optionsOf(entry).mirrorOf);
    if (origin?.id === property.id && mirror) {
      // The mirror has no meaning without the field it mirrors.
      await this.baseRepo.softDeleteProperty(mirror.pageId, mirror.id, trx);
    }
  }

  /**
   * Points a record's relation cell at the given records: the links are
   * replaced, and so is the value on the other side of every link that was
   * added or removed. Returns the records that exist and are now linked.
   */
  private async syncRelation(
    trx: KyselyTransaction,
    property: BaseProperty,
    rowId: string,
    rawValue: unknown,
    workspaceId: string,
    userId: string,
  ): Promise<string[]> {
    const options = optionsOf(property);
    const relationId = String(options.relationId ?? '');
    if (!relationId) return [];

    const isMirror = !!options.mirrorOf;
    const origin = isMirror
      ? await this.baseRepo.findProperty(String(options.mirrorOf), trx)
      : property;
    if (!origin || origin.deletedAt) return [];
    const mirror = isMirror
      ? property
      : await this.baseRepo.findProperty(
          String(optionsOf(origin).mirrorPropertyId ?? ''),
          trx,
        );

    // Which side of a link this record is on, and the field the other
    // records show the link in.
    const side = isMirror ? 'target' : 'source';
    const otherPageId = isMirror ? origin.pageId : String(options.baseId ?? '');
    const otherProperty = isMirror ? origin : mirror;

    const wanted = Array.from(new Set(asIds(rawValue))).slice(0, MAX_LINKS);
    const existing = await this.baseRepo.getLinks(relationId, side, [rowId], trx);
    const previous = existing.map((link) =>
      isMirror ? link.sourceRowId : link.targetRowId,
    );

    const found = await this.baseRepo.findRows(otherPageId, wanted, trx);
    const foundIds = new Set(found.map((row) => row.id));
    const next = wanted.filter((id) => foundIds.has(id));

    await this.baseRepo.deleteLinks(relationId, side, [rowId], trx);
    await this.baseRepo.insertLinks(
      next.map((otherId) => ({
        relationId,
        sourceRowId: isMirror ? otherId : rowId,
        targetRowId: isMirror ? rowId : otherId,
        workspaceId,
      })),
      trx,
    );

    if (otherProperty && !otherProperty.deletedAt) {
      const removed = previous.filter((id) => !next.includes(id));
      const added = next.filter((id) => !previous.includes(id));
      for (const [ids, add] of [
        [removed, false],
        [added, true],
      ] as const) {
        if (!ids.length) continue;
        const rows = await this.baseRepo.findRows(otherPageId, ids, trx);
        for (const row of rows) {
          const current = asIds(cellsOf(row)[otherProperty.id]);
          const updated = add
            ? Array.from(new Set([...current, rowId]))
            : current.filter((id) => id !== rowId);
          await this.baseRepo.patchRowCells(
            otherPageId,
            row.id,
            { [otherProperty.id]: updated.length ? updated : null },
            userId,
            trx,
          );
        }
      }
    }
    return next;
  }

  /** Keeps only the people of the workspace in the person cells of a patch. */
  private async applyPersons(
    properties: BaseProperty[],
    patches: Record<string, unknown | null>,
    workspaceId: string,
    trx: KyselyTransaction,
  ): Promise<void> {
    for (const property of properties) {
      if (property.type !== BasePropertyType.Person) continue;
      if (!(property.id in patches)) continue;
      const ids = asIds(patches[property.id]);
      const users = await this.baseRepo.getUsers(ids, workspaceId, trx);
      const known = new Set(users.map((user) => user.id));
      const valid = ids.filter((id) => known.has(id));
      patches[property.id] = valid.length ? valid : null;
    }
  }

  /** Applies the relation cells of a patch and stores what they became. */
  private async applyRelations(
    trx: KyselyTransaction,
    properties: BaseProperty[],
    rowId: string,
    patches: Record<string, unknown | null>,
    workspaceId: string,
    userId: string,
  ): Promise<void> {
    for (const property of properties) {
      if (property.type !== BasePropertyType.Relation) continue;
      if (!(property.id in patches)) continue;
      const next = await this.syncRelation(
        trx,
        property,
        rowId,
        patches[property.id],
        workspaceId,
        userId,
      );
      patches[property.id] = next.length ? next : null;
    }
  }

  /** Takes deleted records out of the relation cells that point at them. */
  private async removeRowLinks(
    trx: KyselyTransaction,
    rowIds: string[],
    userId: string,
  ): Promise<void> {
    const links = await this.baseRepo.getLinksOfRows(rowIds, trx);
    if (!links.length) return;
    const gone = new Set(rowIds);
    const byRelation = new Map<string, typeof links>();
    for (const link of links) {
      const group = byRelation.get(link.relationId) ?? [];
      group.push(link);
      byRelation.set(link.relationId, group);
    }

    for (const [relationId, group] of byRelation) {
      const related = await this.baseRepo.findRelationProperties(relationId, trx);
      const origin = related.find((entry) => !optionsOf(entry).mirrorOf);
      const mirror = related.find((entry) => !!optionsOf(entry).mirrorOf);

      // The records left on each side, and the deleted ones they pointed at.
      const clean = async (
        property: BaseProperty | undefined,
        ownSide: 'source' | 'target',
      ) => {
        if (!property) return;
        const otherSide = ownSide === 'source' ? 'target' : 'source';
        const own = ownSide === 'source' ? 'sourceRowId' : 'targetRowId';
        const other = otherSide === 'source' ? 'sourceRowId' : 'targetRowId';
        const remaining = new Set(
          group.map((link) => link[own]).filter((id) => !gone.has(id)),
        );
        for (const rowId of remaining) {
          const dropped = new Set(
            group
              .filter((link) => link[own] === rowId && gone.has(link[other]))
              .map((link) => link[other]),
          );
          if (!dropped.size) continue;
          const row = await this.baseRepo.findRow(property.pageId, rowId, trx);
          if (!row) continue;
          const ids = asIds(cellsOf(row)[property.id]).filter(
            (id) => !dropped.has(id),
          );
          await this.baseRepo.patchRowCells(
            property.pageId,
            rowId,
            { [property.id]: ids.length ? ids : null },
            userId,
            trx,
          );
        }
      };

      await clean(origin, 'source');
      await clean(mirror, 'target');
    }
    await this.baseRepo.deleteLinksOfRows(rowIds, trx);
  }

  // ───────────────────────────── records ─────────────────────────────

  async createRow(dto: CreateRowDto, user: User, workspace: Workspace) {
    const { page, properties } = await this.getPropertiesForEdit(
      dto.pageId,
      user,
    );
    const position = await this.positionFor(
      'row',
      page.id,
      null,
      dto.targetId,
      dto.position,
    );
    const patches = sanitizeCells(properties, dto.cells ?? {});

    return executeTx(this.db, async (trx) => {
      await this.applyPersons(properties, patches, workspace.id, trx);
      const cells: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(patches)) {
        if (value !== null) cells[key] = value;
      }

      const row = await this.baseRepo.insertRow(
        {
          pageId: page.id,
          cells: cells as Json,
          position,
          creatorId: user.id,
          lastUpdatedById: user.id,
          workspaceId: workspace.id,
        },
        trx,
      );
      if (!row) throw new NotFoundException('Record not created');

      await this.applyRelations(
        trx,
        properties,
        row.id,
        patches,
        workspace.id,
        user.id,
      );
      const linked = Object.fromEntries(
        Object.entries(patches).filter(([, value]) => value !== null),
      );
      return { ...row, cells: { ...cells, ...linked } as Json };
    });
  }

  async updateRow(dto: UpdateRowDto, user: User) {
    const { page, properties } = await this.getPropertiesForEdit(
      dto.pageId,
      user,
    );
    const patches = sanitizeCells(properties, dto.cells);

    return executeTx(this.db, async (trx) => {
      const existing = await this.baseRepo.findRow(page.id, dto.rowId, trx);
      if (!existing) throw new NotFoundException('Record not found');
      await this.applyPersons(properties, patches, page.workspaceId, trx);
      await this.applyRelations(
        trx,
        properties,
        existing.id,
        patches,
        page.workspaceId,
        user.id,
      );
      const row = await this.baseRepo.patchRowCells(
        page.id,
        dto.rowId,
        patches,
        user.id,
        trx,
      );
      if (!row) throw new NotFoundException('Record not found');
      return row;
    });
  }

  async updateRows(dto: UpdateRowsDto, user: User) {
    const { page, properties } = await this.getPropertiesForEdit(
      dto.pageId,
      user,
    );

    return executeTx(this.db, async (trx) => {
      const rows = [];
      for (const update of dto.updates) {
        if (typeof update?.rowId !== 'string' || !update.cells) {
          throw new BadRequestException('Invalid record update');
        }
        const patches = sanitizeCells(properties, update.cells ?? {});
        if (!Object.keys(patches).length) continue;
        const existing = await this.baseRepo.findRow(page.id, update.rowId, trx);
        if (!existing) throw new NotFoundException('Record not found');
        await this.applyPersons(properties, patches, page.workspaceId, trx);
        await this.applyRelations(
          trx,
          properties,
          existing.id,
          patches,
          page.workspaceId,
          user.id,
        );
        const row = await this.baseRepo.patchRowCells(
          page.id,
          update.rowId,
          patches,
          user.id,
          trx,
        );
        if (!row) throw new NotFoundException('Record not found');
        rows.push(row);
      }
      return rows;
    });
  }

  async deleteRows(dto: DeleteRowsDto, user: User) {
    const page = await this.getBasePage(dto.pageId, user, true);
    return executeTx(this.db, async (trx) => {
      const count = await this.baseRepo.softDeleteRows(page.id, dto.rowIds, trx);
      await this.removeRowLinks(trx, dto.rowIds, user.id);
      return { count };
    });
  }

  // ───────────────────────────── views ─────────────────────────────

  async createView(dto: CreateViewDto, user: User, workspace: Workspace) {
    const page = await this.getBasePage(dto.pageId, user, true);
    const position = await this.positionFor('view', page.id, null, undefined);

    return this.baseRepo.insertView({
      pageId: page.id,
      name: normalizeName(dto.name),
      type: dto.type,
      position,
      config: this.sanitizeConfig(dto.config) as Json,
      workspaceId: workspace.id,
      creatorId: user.id,
    });
  }

  async updateView(dto: UpdateViewDto, user: User) {
    const page = await this.getBasePage(dto.pageId, user, true);
    const patch: Record<string, unknown> = {};
    if (dto.name !== undefined) patch.name = normalizeName(dto.name);
    if (dto.type !== undefined) patch.type = dto.type;
    if (dto.config !== undefined) {
      patch.config = this.sanitizeConfig(dto.config) as Json;
    }

    const view = await this.baseRepo.updateView(page.id, dto.viewId, patch);
    if (!view) throw new NotFoundException('View not found');
    return view;
  }

  async deleteView(dto: ViewIdDto, user: User) {
    const page = await this.getBasePage(dto.pageId, user, true);
    const views = await this.baseRepo.getViews(page.id);
    if (views.length <= 1) {
      throw new BadRequestException('The last view cannot be deleted');
    }
    if (!views.some((view) => view.id === dto.viewId)) {
      throw new NotFoundException('View not found');
    }
    await this.baseRepo.deleteView(page.id, dto.viewId);
    return { id: dto.viewId };
  }

  // ───────────────────────────── shares ─────────────────────────────

  /** A form view's public link; there is at most one per view. */
  async createShare(dto: ViewIdDto, user: User) {
    const page = await this.getBasePage(dto.pageId, user, true);
    const views = await this.baseRepo.getViews(page.id);
    const view = views.find((entry) => entry.id === dto.viewId);
    if (!view) throw new NotFoundException('View not found');
    if (view.type !== BaseViewType.Form) {
      throw new BadRequestException('Only a form view can be shared');
    }
    const existing = await this.baseRepo.findShareByView(page.id, view.id);
    if (existing) return existing;
    return this.baseRepo.insertShare({
      key: generateBaseViewShareKey(),
      viewId: view.id,
      pageId: page.id,
      workspaceId: page.workspaceId,
      access: 'submit',
      creatorId: user.id,
    });
  }

  async deleteShare(dto: ShareIdDto, user: User) {
    const page = await this.getBasePage(dto.pageId, user, true);
    const count = await this.baseRepo.deleteShare(page.id, dto.shareId);
    if (!count) throw new NotFoundException('Share not found');
    return { id: dto.shareId };
  }

  async listShares(dto: BaseIdDto, user: User) {
    const page = await this.getBasePage(dto.pageId, user, false);
    return this.baseRepo.getShares(page.id);
  }

  /** The bases of the workspace the user may open, to point a relation at. */
  async listBases(user: User, workspace: Workspace) {
    const pages = await this.db
      .selectFrom('pages')
      .select(['id', 'title', 'slugId', 'spaceId'])
      .where('workspaceId', '=', workspace.id)
      .where('isBase', '=', true)
      .where('deletedAt', 'is', null)
      .orderBy('createdAt', 'desc')
      .limit(500)
      .execute();

    const visible: Array<{ id: string; title: string; slugId: string; spaceId: string }> = [];
    for (const page of pages) {
      try {
        await this.pageAccessService.validateCanView(page as unknown as Page, user);
        visible.push({
          id: page.id,
          title: page.title ?? '',
          slugId: page.slugId,
          spaceId: page.spaceId,
        });
      } catch {
        // A base the user cannot open is not offered.
      }
    }
    return visible;
  }

  /** The fields a shared form asks for, and how it presents them. */
  private publicForm(
    properties: BaseProperty[],
    view: BaseView,
  ): {
    title: string;
    description: string;
    submitText: string;
    successMessage: string;
    fields: Array<{
      id: string;
      name: string;
      type: string;
      typeOptions: unknown;
      required: boolean;
    }>;
  } {
    const config = isPlainObject(view.config) ? view.config : {};
    const form = isPlainObject(config.form) ? config.form : {};
    const fieldConfig = isPlainObject(form.fields) ? form.fields : {};
    const text = (value: unknown, fallback: string) =>
      typeof value === 'string' && value.trim() ? value.trim().slice(0, 500) : fallback;

    return {
      title: text(form.title, view.name),
      description: text(form.description, ''),
      submitText: text(form.submitText, 'Submit'),
      successMessage: text(form.successMessage, 'Thank you'),
      fields: properties
        .filter((property) => PUBLIC_FORM_TYPES.includes(property.type))
        .filter((property) => {
          const entry = fieldConfig[property.id];
          return !(isPlainObject(entry) && entry.visible === false);
        })
        .map((property) => {
          const entry = fieldConfig[property.id];
          return {
            id: property.id,
            name: property.name,
            type: property.type,
            typeOptions: property.typeOptions,
            required: isPlainObject(entry) && entry.required === true,
          };
        }),
    };
  }

  /** What a visitor of a shared form gets to see: the form and nothing else. */
  async getPublicForm(dto: PublicFormDto) {
    const share = await this.baseRepo.findShareByKey(dto.key);
    if (!share || share.access !== 'submit') {
      throw new NotFoundException('Form not found');
    }
    const page = await this.pageRepo.findById(share.pageId);
    if (!page || page.deletedAt || !page.isBase) {
      throw new NotFoundException('Form not found');
    }
    const view = await this.baseRepo.findView(page.id, share.viewId);
    if (!view || view.type !== BaseViewType.Form) {
      throw new NotFoundException('Form not found');
    }
    const properties = await this.baseRepo.getProperties(page.id);
    return { ...this.publicForm(properties, view), baseTitle: page.title ?? '' };
  }

  /** Adds the record a visitor of a shared form filled in. */
  async submitPublicForm(dto: SubmitFormDto, address: string) {
    const now = Date.now();
    const bucket = `${dto.key}:${address}`;
    const recent = (formSubmissions.get(bucket) ?? []).filter(
      (at) => now - at < FORM_RATE_WINDOW_MS,
    );
    if (recent.length >= FORM_RATE_LIMIT) {
      throw new BadRequestException('Too many submissions, please try again later');
    }
    formSubmissions.set(bucket, [...recent, now]);
    if (formSubmissions.size > 10_000) {
      for (const [key, times] of formSubmissions) {
        if (!times.some((at) => now - at < FORM_RATE_WINDOW_MS)) {
          formSubmissions.delete(key);
        }
      }
    }

    const share = await this.baseRepo.findShareByKey(dto.key);
    if (!share || share.access !== 'submit') {
      throw new NotFoundException('Form not found');
    }
    const page = await this.pageRepo.findById(share.pageId);
    if (!page || page.deletedAt || !page.isBase) {
      throw new NotFoundException('Form not found');
    }
    const view = await this.baseRepo.findView(page.id, share.viewId);
    if (!view || view.type !== BaseViewType.Form) {
      throw new NotFoundException('Form not found');
    }
    const properties = await this.baseRepo.getProperties(page.id);
    const form = this.publicForm(properties, view);
    const fields = form.fields.map((field) => ({
      id: field.id,
      type: field.type,
      typeOptions: field.typeOptions,
    }));

    // Only the fields the form shows are taken, and a required one must be filled.
    const patches = sanitizeCells(fields, dto.cells ?? {});
    const cells: Record<string, unknown> = {};
    for (const field of form.fields) {
      const value = patches[field.id];
      if (field.required && (value === null || value === undefined)) {
        throw new BadRequestException(`"${field.name}" is required`);
      }
      if (value !== null && value !== undefined) cells[field.id] = value;
    }

    const position = await this.positionFor('row', page.id, null, undefined);
    await this.baseRepo.insertRow({
      pageId: page.id,
      cells: cells as Json,
      position,
      creatorId: null,
      lastUpdatedById: null,
      workspaceId: page.workspaceId,
    });
    return { ok: true };
  }

  // ───────────────────────────── ordering ─────────────────────────────

  async reorder(kind: BaseItemKind, dto: ReorderDto, user: User) {
    const page = await this.getBasePage(dto.pageId, user, true);
    const position = await this.positionFor(
      kind,
      page.id,
      dto.id,
      dto.targetId,
      dto.position,
    );

    switch (kind) {
      case 'property':
        await this.baseRepo.updateProperty(page.id, dto.id, { position });
        break;
      case 'row':
        await this.baseRepo.updateRowPosition(page.id, dto.id, position);
        break;
      default:
        await this.baseRepo.updateView(page.id, dto.id, { position });
    }
    return { id: dto.id, position };
  }
}
