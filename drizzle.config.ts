import { defineConfig } from "drizzle-kit";

// Yalnızca SQL dosyası üretir (db:generate). Uygulama scripts/migrate.ts ile yapılır; `push` kullanılmaz.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema/index.ts",
  out: "./drizzle",
  strict: true,
});
