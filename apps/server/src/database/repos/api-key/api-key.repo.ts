import { Injectable } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import {
  ApiKey,
  InsertableApiKey,
} from '@docmost/db/types/entity.types';
import { DB } from '@docmost/db/types/db';
import { ExpressionBuilder, sql } from 'kysely';
import { jsonObjectFrom } from 'kysely/helpers/postgres';

export type ApiKeyWithCreator = ApiKey & {
  creator: { id: string; name: string; email: string } | null;
};

@Injectable()
export class ApiKeyRepo {
  constructor(@InjectKysely() private readonly db: KyselyDB) {}

  async insert(values: InsertableApiKey): Promise<ApiKey | undefined> {
    return this.db
      .insertInto('apiKeys')
      .values(values)
      .returningAll()
      .executeTakeFirst();
  }

  async findActiveById(id: string): Promise<ApiKey | undefined> {
    return this.db
      .selectFrom('apiKeys')
      .selectAll()
      .where('id', '=', id)
      .where('deletedAt', 'is', null)
      .executeTakeFirst();
  }

  async findActiveByWorkspace(
    workspaceId: string,
    creatorId?: string,
  ): Promise<ApiKeyWithCreator[]> {
    return this.db
      .selectFrom('apiKeys')
      .selectAll()
      .select((eb) => this.withCreator(eb))
      .where('workspaceId', '=', workspaceId)
      .where('deletedAt', 'is', null)
      .$if(creatorId !== undefined, (qb) =>
        qb.where('creatorId', '=', creatorId!),
      )
      .orderBy('createdAt', 'desc')
      .execute();
  }

  async softDelete(
    id: string,
    workspaceId: string,
  ): Promise<ApiKey | undefined> {
    const now = new Date();
    return this.db
      .updateTable('apiKeys')
      .set({ deletedAt: now, updatedAt: now })
      .where('id', '=', id)
      .where('workspaceId', '=', workspaceId)
      .where('deletedAt', 'is', null)
      .returningAll()
      .executeTakeFirst();
  }

  // At most one write a minute per key, however often it is used.
  async touchLastUsed(id: string): Promise<void> {
    await this.db
      .updateTable('apiKeys')
      .set({ lastUsedAt: new Date() })
      .where('id', '=', id)
      .where((eb) =>
        eb.or([
          eb('lastUsedAt', 'is', null),
          eb('lastUsedAt', '<', sql<Date>`now() - interval '1 minute'`),
        ]),
      )
      .execute();
  }

  private withCreator(eb: ExpressionBuilder<DB, 'apiKeys'>) {
    return jsonObjectFrom(
      eb
        .selectFrom('users')
        .select(['users.id', 'users.name', 'users.email'])
        .whereRef('users.id', '=', 'apiKeys.creatorId'),
    ).as('creator');
  }
}
