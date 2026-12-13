import { randomUUID } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { Json } from '@docmost/db/types/db';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { SaveExcalidrawLibraryDto } from './dto/excalidraw-library.dto';

const MAX_ELEMENTS_PER_ITEM = 500;
const MAX_BYTES = 8 * 1024 * 1024;

type LibraryItem = {
  id: string;
  status: 'published' | 'unpublished';
  created: number;
  name?: string;
  elements: Record<string, unknown>[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A link an element can open, or nothing. */
function safeLink(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value) return undefined;
  try {
    const url = new URL(value);
    return ['http:', 'https:', 'mailto:'].includes(url.protocol)
      ? url.href
      : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The items as they are kept: what the editor draws and nothing else. A link
 * an element carries is only kept when it opens a page or a mail.
 */
function libraryItems(library: unknown[]): LibraryItem[] {
  if (JSON.stringify(library).length > MAX_BYTES) {
    throw new BadRequestException('The library is too large');
  }

  return library.map((entry) => {
    if (
      !isRecord(entry) ||
      typeof entry.id !== 'string' ||
      !entry.id ||
      entry.id.length > 128 ||
      (entry.status !== 'published' && entry.status !== 'unpublished') ||
      typeof entry.created !== 'number' ||
      !Number.isFinite(entry.created) ||
      !Array.isArray(entry.elements) ||
      entry.elements.length > MAX_ELEMENTS_PER_ITEM
    ) {
      throw new BadRequestException('Invalid library item');
    }

    const elements = entry.elements.map((element) => {
      if (
        !isRecord(element) ||
        typeof element.id !== 'string' ||
        typeof element.type !== 'string'
      ) {
        throw new BadRequestException('Invalid library element');
      }
      if (element.link === undefined) return element;
      const link = safeLink(element.link);
      const { link: _dropped, ...rest } = element;
      return link ? { ...rest, link } : rest;
    });

    return {
      id: entry.id,
      status: entry.status,
      created: entry.created,
      ...(typeof entry.name === 'string'
        ? { name: entry.name.slice(0, 255) }
        : {}),
      elements,
    };
  });
}

@Injectable()
export class ExcalidrawLibraryService {
  constructor(@InjectKysely() private readonly db: KyselyDB) {}

  async get(workspace: Workspace) {
    const row = await this.db
      .selectFrom('excalidrawLibraries')
      .selectAll()
      .where('workspaceId', '=', workspace.id)
      .executeTakeFirst();

    return {
      library: row?.library ?? [],
      version: row?.version ?? 0,
      seeded: row?.seeded ?? false,
    };
  }

  async save(workspace: Workspace, user: User, dto: SaveExcalidrawLibraryDto) {
    const items = libraryItems(dto.library);
    const now = new Date();
    const row = await this.db
      .selectFrom('excalidrawLibraries')
      .selectAll()
      .where('workspaceId', '=', workspace.id)
      .executeTakeFirst();

    if (!row) {
      if (dto.version !== 0) {
        throw new ConflictException('The library has changed, reload it');
      }
      await this.db
        .insertInto('excalidrawLibraries')
        .values({
          id: randomUUID(),
          workspaceId: workspace.id,
          library: items as unknown as Json,
          version: 1,
          seeded: true,
          createdAt: now,
          updatedAt: now,
          updatedById: user.id,
        })
        .execute();
      return { version: 1 };
    }

    const updated = await this.db
      .updateTable('excalidrawLibraries')
      .set({
        library: items as unknown as Json,
        version: row.version + 1,
        seeded: true,
        updatedAt: now,
        updatedById: user.id,
      })
      .where('id', '=', row.id)
      .where('version', '=', dto.version)
      .executeTakeFirst();

    if (Number(updated.numUpdatedRows) === 0) {
      throw new ConflictException('The library has changed, reload it');
    }
    return { version: row.version + 1 };
  }
}
