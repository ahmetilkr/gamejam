import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createDatabase } from "../src/db/client";

// Kullanım: npm run db:migrate (gamejam_dev) veya npm run db:migrate:test (gamejam_test)
const target = process.argv[2];
const variable = target === "dev" ? "DATABASE_URL" : target === "test" ? "TEST_DATABASE_URL" : undefined;
if (!variable) throw new Error("Hedef belirt: dev veya test");
const url = process.env[variable];
if (!url) throw new Error(`${variable} tanımlı değil. .env.example dosyasına bak.`);

const name = new URL(url).pathname.slice(1);
if (name.endsWith("_test") !== (target === "test")) {
  throw new Error(`${variable} beklenen türde bir veritabanını göstermiyor: ${name}`);
}

const { db, close } = createDatabase(url);
try {
  await migrate(db, { migrationsFolder: "./drizzle" });
  console.log(`Migrasyonlar uygulandı: ${name}`);
} finally {
  await close();
}
