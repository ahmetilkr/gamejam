import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { getEnv } from "@/env";
import * as schema from "./schema";

export function createDatabase(url: string) {
  const pool = new Pool({ connectionString: url });
  return { db: drizzle(pool, { schema }), close: () => pool.end() };
}

export type Database = ReturnType<typeof createDatabase>["db"];
/** Kilit alan işlemler bunu ister; böylece transaction dışında çağrılamaz. */
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

// Geliştirmede modül yeniden yüklenince yeni havuz açılmasın diye globalThis'te tutulur.
const globalStore = globalThis as typeof globalThis & { gamejamDb?: Database };
export const getDb = (): Database => (globalStore.gamejamDb ??= createDatabase(getEnv().DATABASE_URL).db);
