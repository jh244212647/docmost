import { type Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await sql`
    ALTER TABLE attachments
      DROP CONSTRAINT IF EXISTS attachments_diagram_type_check
  `.execute(db);
  await sql`
    ALTER TABLE attachments
      ADD CONSTRAINT attachments_diagram_type_check
      CHECK (diagram_type IN ('drawio', 'excalidraw', 'mindmap'))
  `.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`
    ALTER TABLE attachments
      DROP CONSTRAINT IF EXISTS attachments_diagram_type_check
  `.execute(db);
  await sql`
    ALTER TABLE attachments
      ADD CONSTRAINT attachments_diagram_type_check
      CHECK (diagram_type IN ('drawio', 'excalidraw'))
  `.execute(db);
}
