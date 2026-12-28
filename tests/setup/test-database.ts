import { existsSync } from "node:fs";
import { createDatabase } from "@/db/client";

/** Testler satır siler; adı `_test` ile bitmeyen hiçbir veritabanında çalışmaz. */
export function assertTestDatabaseName(name: string) {
  if (!name.endsWith("_test")) throw new Error(`Testler yalnızca _test ile biten veritabanında çalışır: "${name}"`);
}

export function testDatabaseUrl(): string {
  if (!process.env.TEST_DATABASE_URL && existsSync(".env")) process.loadEnvFile(".env");
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL tanımlı değil.");
  assertTestDatabaseName(new URL(url).pathname.slice(1));
  return url;
}

export const openTestDatabase = () => createDatabase(testDatabaseUrl());
