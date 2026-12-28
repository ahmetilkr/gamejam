import { randomBytes } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { testDatabaseUrl } from "./tests/setup/test-database";

const PORT = 3100;
const url = `http://localhost:${PORT}`;
/** Yalnızca test dosyası değişirken: sunucu elle açıksa yeniden derlenmez. Tam denetimde kullanılmaz. */
const isServerRunning = process.env.E2E_REUSE === "1";

const env = {
  DATABASE_URL: testDatabaseUrl(), APP_URL: url, STORAGE_DIR: path.join(tmpdir(), "gamejam-e2e-storage"),
  GAMES_URL: `http://127.0.0.1:${PORT + 1}`, GAMES_SECRET: randomBytes(32).toString("base64url"), TWO_FACTOR_KEY: randomBytes(32).toString("base64url"),
};

// Üretim derlemesi test veritabanıyla ayrı portta açılır; 3000'deki uygulamaya dokunulmaz.
export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  outputDir: "test-results",
  workers: 4,
  timeout: 45_000,
  forbidOnly: true,
  // Tarayıcı indirilmez; bilgisayardaki Microsoft Edge kullanılır.
  use: { baseURL: url, channel: "msedge", actionTimeout: 8_000, navigationTimeout: 20_000, locale: "tr-TR", timezoneId: "Europe/Istanbul" },
  projects: [{ name: "masaustu", use: { ...devices["Desktop Edge"], channel: "msedge" } }],
  webServer: [{
    command: `npm run build && npx next start -H localhost -p ${PORT}`,
    url: `${url}/giris`,
    timeout: 180_000,
    reuseExistingServer: isServerRunning,
    env,
  }, {
    command: "npx tsx scripts/games-server.mts",
    port: PORT + 1,
    reuseExistingServer: isServerRunning,
    env,
  }],
});
