import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { assertTestDatabaseName, openTestDatabase } from "./test-database";

export default async function setup() {
  const { db, close } = openTestDatabase();
  try {
    // Adres yanıltıcı olabilir; bağlanılan veritabanının gerçek adı da denetlenir.
    const { rows } = await db.execute<{ name: string }>(sql`select current_database() as name`);
    assertTestDatabaseName(rows[0].name);
    await migrate(db, { migrationsFolder: "./drizzle" });
    await db.execute(sql`
      do $$ begin
        execute (select 'truncate ' || string_agg(format('%I.%I', schemaname, tablename), ', ')
                 from pg_tables where schemaname = 'public');
      end $$`);
  } finally {
    await close();
  }
}
