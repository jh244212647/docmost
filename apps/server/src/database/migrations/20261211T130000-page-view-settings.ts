import { type Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .alterTable('pages')
    .addColumn('page_density', 'text', (col) =>
      col.check(sql`page_density IN ('compact', 'relaxed')`),
    )
    .addColumn('page_font_size', 'text', (col) =>
      col.check(sql`page_font_size IN ('small', 'large')`),
    )
    .addColumn('description', 'text')
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema
    .alterTable('pages')
    .dropColumn('description')
    .dropColumn('page_font_size')
    .dropColumn('page_density')
    .execute();
}
