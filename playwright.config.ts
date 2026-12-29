import { randomBytes } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { HTTP_APP_PORT, HTTPS_APP_PORT } from "./tests/e2e/ports";
import { testDatabaseUrl } from "./tests/setup/test-database";

// Firefox ve WebKit proje içindeki node_modules'a iner (npm run browsers); bilgisayara kurulum yapılmaz.
process.env.PLAYWRIGHT_BROWSERS_PATH = "0";

const POLICY = "two-factor-policy.spec.ts";
const url = `http://localhost:${HTTP_APP_PORT}`;
const httpsUrl = `https://localhost:${HTTPS_APP_PORT}`;
/** Yalnızca test dosyası değişirken: sunucu elle açıksa yeniden derlenmez. Tam denetimde kullanılmaz. */
const isServerRunning = process.env.E2E_REUSE === "1";

const env = {
  DATABASE_URL: testDatabaseUrl(), STORAGE_DIR: path.join(tmpdir(), "gamejam-e2e-storage"),
  SMTP_USER: "", SMTP_PASSWORD: "", NEXT_DIST_DIR: ".next-test",
  GAMES_SECRET: randomBytes(32).toString("base64url"), TWO_FACTOR_KEY: randomBytes(32).toString("base64url"),
};

// Üretim derlemesi test veritabanıyla ayrı portta açılır; 3000'deki uygulamaya dokunulmaz.
export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  outputDir: "test-results",
  workers: 4,
  timeout: 60_000,
  // Tarayıcılar aynı anda çalışırken bilgisayar yavaşlar.
  expect: { timeout: 10_000 },
  forbidOnly: true,
  use: { baseURL: url, actionTimeout: 8_000, navigationTimeout: 20_000, locale: "tr-TR", timezoneId: "Europe/Istanbul" },
  projects: [
    // Edge bilgisayarda kuruludur, indirilmez.
    { name: "edge", testIgnore: POLICY, use: { ...devices["Desktop Edge"], channel: "msedge" } },
    // Kurulu Google Chrome; her test boş bir profille açılır, kişinin kendi profili ve pencereleri kullanılmaz.
    { name: "chrome", testIgnore: POLICY, use: { ...devices["Desktop Chrome"], channel: "chrome" } },
    { name: "firefox", testIgnore: POLICY, use: { ...devices["Desktop Firefox"] } },
    // Safari'nin motoru; Windows'taki WebKit gerçek Safari değildir.
    // Windows'taki WebKit dört pencere birden açıkken ara sıra kare çizmeyi bırakıyor; bu yüzden en çok iki.
    { name: "webkit", workers: 2, testIgnore: POLICY, use: { ...devices["Desktop Safari"], baseURL: httpsUrl, ignoreHTTPSErrors: true } },
    // Bütün hesapları etkileyen ayarı değiştirdiği için diğerlerinden sonra tek başına çalışır.
    { name: "zorunluluk", testMatch: POLICY, dependencies: ["edge", "chrome", "firefox", "webkit"], use: { ...devices["Desktop Edge"], channel: "msedge" } },
  ],
  webServer: {
    command: "npx tsx tests/e2e/servers.mts",
    url: `${httpsUrl}/giris`, ignoreHTTPSErrors: true,
    timeout: 240_000, reuseExistingServer: isServerRunning, env,
  },
});
