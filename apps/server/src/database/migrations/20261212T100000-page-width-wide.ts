import { type Kysely, sql } from 'kysely';

// Adds the "wide" page width (1120px column). The column's check constraint
// was created inline with the column, so Postgres named it after the table
// and column; it is replaced with one that has the same name.

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .alterTable('pages')
    .dropConstraint('pages_page_width_check')
    .execute();

  await db.schema
    .alterTable('pages')
    .addCheckConstraint(
      'pages_page_width_check',
      sql`page_width IN ('default', 'wide', 'a3', 'full')`,
    )
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  // Fails while a page is set to "wide": set those pages to "default" first.
  await db.schema
    .alterTable('pages')
    .dropConstraint('pages_page_width_check')
    .execute();

  await db.schema
    .alterTable('pages')
    .addCheckConstraint(
      'pages_page_width_check',
      sql`page_width IN ('default', 'a3', 'full')`,
    )
    .execute();
}
