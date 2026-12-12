import { Injectable } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { KyselyDB, KyselyTransaction } from '@docmost/db/types/kysely.types';
import {
  BaseProperty,
  BaseRow,
  BaseRowLink,
  BaseView,
  BaseViewShare,
  InsertableBaseProperty,
  InsertableBaseRow,
  InsertableBaseRowLink,
  InsertableBaseView,
  InsertableBaseViewShare,
  UpdatableBaseProperty,
  UpdatableBaseView,
} from '@docmost/db/types/entity.types';

/** What a record may show of the people it refers to. */
export interface BaseUser {
  id: string;
  name: string | null;
  email: string | null;
  avatarUrl: string | null;
}
import { dbOrTx } from '@docmost/db/utils';

export type BaseItemKind = 'property' | 'row' | 'view';

export interface PositionedItem {
  id: string;
  position: string;
}

/**
 * Reads and writes the three tables a base is made of. Everything is scoped
 * by `pageId`, so a caller can never reach another base's data by guessing
 * an id.
 */
@Injectable()
export class BaseRepo {
  constructor(@InjectKysely() private readonly db: KyselyDB) {}

  // ───────────────────────────── fields ─────────────────────────────

  async getProperties(
    pageId: string,
    trx?: KyselyTransaction,
  ): Promise<BaseProperty[]> {
    return dbOrTx(this.db, trx)
      .selectFrom('baseProperties')
      .selectAll()
      .where('pageId', '=', pageId)
      .where('deletedAt', 'is', null)
      .orderBy('position', (ob) => ob.collate('C').asc())
      .orderBy('id', 'asc')
      .execute();
  }

  async insertProperty(
    property: InsertableBaseProperty,
    trx?: KyselyTransaction,
  ): Promise<BaseProperty | undefined> {
    return dbOrTx(this.db, trx)
      .insertInto('baseProperties')
      .values(property)
      .returningAll()
      .executeTakeFirst();
  }

  async updateProperty(
    pageId: string,
    propertyId: string,
    patch: UpdatableBaseProperty,
    trx?: KyselyTransaction,
  ): Promise<BaseProperty | undefined> {
    return dbOrTx(this.db, trx)
      .updateTable('baseProperties')
      .set({ ...patch, updatedAt: new Date() })
      .where('pageId', '=', pageId)
      .where('id', '=', propertyId)
      .where('deletedAt', 'is', null)
      .returningAll()
      .executeTakeFirst();
  }

  /** Makes the given field the primary one and all others not. */
  async setPrimaryProperty(
    pageId: string,
    propertyId: string,
    trx?: KyselyTransaction,
  ): Promise<void> {
    const db = dbOrTx(this.db, trx);
    await db
      .updateTable('baseProperties')
      .set({ isPrimary: sql`id = ${propertyId}` })
      .where('pageId', '=', pageId)
      .where('deletedAt', 'is', null)
      .execute();
  }

  async softDeleteProperty(
    pageId: string,
    propertyId: string,
    trx?: KyselyTransaction,
  ): Promise<void> {
    await dbOrTx(this.db, trx)
      .updateTable('baseProperties')
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where('pageId', '=', pageId)
      .where('id', '=', propertyId)
      .where('deletedAt', 'is', null)
      .execute();
  }

  /** A field by its id, whichever base it belongs to. */
  async findProperty(
    propertyId: string,
    trx?: KyselyTransaction,
  ): Promise<BaseProperty | undefined> {
    return dbOrTx(this.db, trx)
      .selectFrom('baseProperties')
      .selectAll()
      .where('id', '=', propertyId)
      .executeTakeFirst();
  }

  // ───────────────────────────── records ─────────────────────────────

  async getRows(pageId: string, trx?: KyselyTransaction): Promise<BaseRow[]> {
    return dbOrTx(this.db, trx)
      .selectFrom('baseRows')
      .selectAll()
      .where('pageId', '=', pageId)
      .where('deletedAt', 'is', null)
      .orderBy('position', (ob) => ob.collate('C').asc())
      .orderBy('id', 'asc')
      .execute();
  }

  async findRow(
    pageId: string,
    rowId: string,
    trx?: KyselyTransaction,
  ): Promise<BaseRow | undefined> {
    return dbOrTx(this.db, trx)
      .selectFrom('baseRows')
      .selectAll()
      .where('pageId', '=', pageId)
      .where('id', '=', rowId)
      .where('deletedAt', 'is', null)
      .executeTakeFirst();
  }

  async insertRow(
    row: InsertableBaseRow,
    trx?: KyselyTransaction,
  ): Promise<BaseRow | undefined> {
    return dbOrTx(this.db, trx)
      .insertInto('baseRows')
      .values(row)
      .returningAll()
      .executeTakeFirst();
  }

  /**
   * Merges `patches` into a record's cells. A patch value of `null` removes
   * the key, anything else replaces it; keys that are not in `patches` are
   * left alone, so two people editing different cells of one record do not
   * overwrite each other.
   */
  async patchRowCells(
    pageId: string,
    rowId: string,
    patches: Record<string, unknown | null>,
    userId: string,
    trx?: KyselyTransaction,
  ): Promise<BaseRow | undefined> {
    return dbOrTx(this.db, trx)
      .updateTable('baseRows')
      .set({
        // The driver would send a string bound straight to `jsonb` as a JSON string
        // scalar, which the function treats as "no patches"; go through text.
        cells: sql`jsonb_set_many(cells, ${JSON.stringify(patches)}::text::jsonb)`,
        lastUpdatedById: userId,
        updatedAt: new Date(),
      })
      .where('pageId', '=', pageId)
      .where('id', '=', rowId)
      .where('deletedAt', 'is', null)
      .returningAll()
      .executeTakeFirst();
  }

  async findRows(
    pageId: string,
    rowIds: string[],
    trx?: KyselyTransaction,
  ): Promise<BaseRow[]> {
    if (!rowIds.length) return [];
    return dbOrTx(this.db, trx)
      .selectFrom('baseRows')
      .selectAll()
      .where('pageId', '=', pageId)
      .where('id', 'in', rowIds)
      .where('deletedAt', 'is', null)
      .execute();
  }

  /** Drops a deleted field's values from every record of the base. */
  async removeCellKey(
    pageId: string,
    propertyId: string,
    trx?: KyselyTransaction,
  ): Promise<void> {
    await dbOrTx(this.db, trx)
      .updateTable('baseRows')
      .set({ cells: sql`cells - ${propertyId}`, updatedAt: new Date() })
      .where('pageId', '=', pageId)
      .where(sql<boolean>`cells ? ${propertyId}`)
      .execute();
  }

  async updateRowPosition(
    pageId: string,
    rowId: string,
    position: string,
    trx?: KyselyTransaction,
  ): Promise<void> {
    await dbOrTx(this.db, trx)
      .updateTable('baseRows')
      .set({ position, updatedAt: new Date() })
      .where('pageId', '=', pageId)
      .where('id', '=', rowId)
      .where('deletedAt', 'is', null)
      .execute();
  }

  async softDeleteRows(
    pageId: string,
    rowIds: string[],
    trx?: KyselyTransaction,
  ): Promise<number> {
    if (!rowIds.length) return 0;
    const result = await dbOrTx(this.db, trx)
      .updateTable('baseRows')
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where('pageId', '=', pageId)
      .where('id', 'in', rowIds)
      .where('deletedAt', 'is', null)
      .executeTakeFirst();
    return Number(result?.numUpdatedRows ?? 0);
  }

  // ───────────────────────────── links ─────────────────────────────

  /** The links of one relation, on either side of the given records. */
  async getLinks(
    relationId: string,
    side: 'source' | 'target',
    rowIds: string[],
    trx?: KyselyTransaction,
  ): Promise<BaseRowLink[]> {
    if (!rowIds.length) return [];
    return dbOrTx(this.db, trx)
      .selectFrom('baseRowLinks')
      .selectAll()
      .where('relationId', '=', relationId)
      .where(side === 'source' ? 'sourceRowId' : 'targetRowId', 'in', rowIds)
      .execute();
  }

  async insertLinks(
    links: InsertableBaseRowLink[],
    trx?: KyselyTransaction,
  ): Promise<void> {
    if (!links.length) return;
    await dbOrTx(this.db, trx)
      .insertInto('baseRowLinks')
      .values(links)
      .onConflict((oc) => oc.doNothing())
      .execute();
  }

  async deleteLinks(
    relationId: string,
    side: 'source' | 'target',
    rowIds: string[],
    trx?: KyselyTransaction,
  ): Promise<void> {
    if (!rowIds.length) return;
    await dbOrTx(this.db, trx)
      .deleteFrom('baseRowLinks')
      .where('relationId', '=', relationId)
      .where(side === 'source' ? 'sourceRowId' : 'targetRowId', 'in', rowIds)
      .execute();
  }

  async deleteRelationLinks(
    relationId: string,
    trx?: KyselyTransaction,
  ): Promise<void> {
    await dbOrTx(this.db, trx)
      .deleteFrom('baseRowLinks')
      .where('relationId', '=', relationId)
      .execute();
  }

  /** Every link that has one of the records on either side, of any relation. */
  async getLinksOfRows(
    rowIds: string[],
    trx?: KyselyTransaction,
  ): Promise<BaseRowLink[]> {
    if (!rowIds.length) return [];
    return dbOrTx(this.db, trx)
      .selectFrom('baseRowLinks')
      .selectAll()
      .where((eb) =>
        eb.or([
          eb('sourceRowId', 'in', rowIds),
          eb('targetRowId', 'in', rowIds),
        ]),
      )
      .execute();
  }

  async deleteLinksOfRows(
    rowIds: string[],
    trx?: KyselyTransaction,
  ): Promise<void> {
    if (!rowIds.length) return;
    await dbOrTx(this.db, trx)
      .deleteFrom('baseRowLinks')
      .where((eb) =>
        eb.or([
          eb('sourceRowId', 'in', rowIds),
          eb('targetRowId', 'in', rowIds),
        ]),
      )
      .execute();
  }

  /** The fields of one relation: the one it starts from and its mirror. */
  async findRelationProperties(
    relationId: string,
    trx?: KyselyTransaction,
  ): Promise<BaseProperty[]> {
    return dbOrTx(this.db, trx)
      .selectFrom('baseProperties')
      .selectAll()
      .where('type', '=', 'relation')
      .where('deletedAt', 'is', null)
      .where(sql<string>`type_options->>'relationId'`, '=', relationId)
      .execute();
  }

  // ───────────────────────────── people ─────────────────────────────

  /** The users with the given ids, as much as a record may show of them. */
  async getUsers(
    userIds: string[],
    workspaceId?: string,
    trx?: KyselyTransaction,
  ): Promise<BaseUser[]> {
    if (!userIds.length) return [];
    let query = dbOrTx(this.db, trx)
      .selectFrom('users')
      .select(['id', 'name', 'email', 'avatarUrl'])
      .where('id', 'in', userIds)
      .where('deletedAt', 'is', null);
    if (workspaceId) {
      query = query.where('workspaceId', '=', workspaceId);
    }
    return query.execute();
  }

  // ───────────────────────────── shares ─────────────────────────────

  async getShares(
    pageId: string,
    trx?: KyselyTransaction,
  ): Promise<BaseViewShare[]> {
    return dbOrTx(this.db, trx)
      .selectFrom('baseViewShares')
      .selectAll()
      .where('pageId', '=', pageId)
      .execute();
  }

  async findShareByView(
    pageId: string,
    viewId: string,
    trx?: KyselyTransaction,
  ): Promise<BaseViewShare | undefined> {
    return dbOrTx(this.db, trx)
      .selectFrom('baseViewShares')
      .selectAll()
      .where('pageId', '=', pageId)
      .where('viewId', '=', viewId)
      .executeTakeFirst();
  }

  async findShareByKey(
    key: string,
    trx?: KyselyTransaction,
  ): Promise<BaseViewShare | undefined> {
    return dbOrTx(this.db, trx)
      .selectFrom('baseViewShares')
      .selectAll()
      .where('key', '=', key)
      .executeTakeFirst();
  }

  async insertShare(
    share: InsertableBaseViewShare,
    trx?: KyselyTransaction,
  ): Promise<BaseViewShare | undefined> {
    return dbOrTx(this.db, trx)
      .insertInto('baseViewShares')
      .values(share)
      .returningAll()
      .executeTakeFirst();
  }

  async deleteShare(
    pageId: string,
    shareId: string,
    trx?: KyselyTransaction,
  ): Promise<number> {
    const result = await dbOrTx(this.db, trx)
      .deleteFrom('baseViewShares')
      .where('pageId', '=', pageId)
      .where('id', '=', shareId)
      .executeTakeFirst();
    return Number(result?.numDeletedRows ?? 0);
  }

  // ───────────────────────────── views ─────────────────────────────

  async getViews(pageId: string, trx?: KyselyTransaction): Promise<BaseView[]> {
    return dbOrTx(this.db, trx)
      .selectFrom('baseViews')
      .selectAll()
      .where('pageId', '=', pageId)
      .orderBy('position', (ob) => ob.collate('C').asc())
      .orderBy('id', 'asc')
      .execute();
  }

  async findView(
    pageId: string,
    viewId: string,
    trx?: KyselyTransaction,
  ): Promise<BaseView | undefined> {
    return dbOrTx(this.db, trx)
      .selectFrom('baseViews')
      .selectAll()
      .where('pageId', '=', pageId)
      .where('id', '=', viewId)
      .executeTakeFirst();
  }

  async insertView(
    view: InsertableBaseView,
    trx?: KyselyTransaction,
  ): Promise<BaseView | undefined> {
    return dbOrTx(this.db, trx)
      .insertInto('baseViews')
      .values(view)
      .returningAll()
      .executeTakeFirst();
  }

  async updateView(
    pageId: string,
    viewId: string,
    patch: UpdatableBaseView,
    trx?: KyselyTransaction,
  ): Promise<BaseView | undefined> {
    return dbOrTx(this.db, trx)
      .updateTable('baseViews')
      .set({ ...patch, updatedAt: new Date() })
      .where('pageId', '=', pageId)
      .where('id', '=', viewId)
      .returningAll()
      .executeTakeFirst();
  }

  async deleteView(
    pageId: string,
    viewId: string,
    trx?: KyselyTransaction,
  ): Promise<void> {
    await dbOrTx(this.db, trx)
      .deleteFrom('baseViews')
      .where('pageId', '=', pageId)
      .where('id', '=', viewId)
      .execute();
  }

  // ───────────────────────────── ordering ─────────────────────────────

  /** The live items of one kind in display order, with only what ordering needs. */
  async getPositions(
    kind: BaseItemKind,
    pageId: string,
    trx?: KyselyTransaction,
  ): Promise<PositionedItem[]> {
    const db = dbOrTx(this.db, trx);
    const select = (
      table: 'baseProperties' | 'baseRows' | 'baseViews',
      softDeleted: boolean,
    ) => {
      const query = db
        .selectFrom(table)
        .select(['id', 'position'])
        .where('pageId', '=', pageId);
      return (softDeleted ? query.where('deletedAt', 'is', null) : query)
        .orderBy('position', (ob) => ob.collate('C').asc())
        .orderBy('id', 'asc')
        .execute();
    };

    switch (kind) {
      case 'property':
        return select('baseProperties', true);
      case 'row':
        return select('baseRows', true);
      default:
        return select('baseViews', false);
    }
  }
}
