import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const LAST_ADMIN = "tests/db/last-admin.test.ts";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    // Testler `.env` dosyasını okur; oradaki gerçek e-posta hesabı boşaltılır.
    env: { SMTP_USER: "", SMTP_PASSWORD: "" },
    globalSetup: ["./tests/setup/global-setup.ts"],
    projects: [
      {
        extends: true,
        test: { name: "genel", include: ["tests/**/*.test.ts"], exclude: [LAST_ADMIN], sequence: { groupOrder: 0 } },
      },
      // Bütün yöneticileri etkileyen testler diğerleri bittikten sonra çalışır.
      { extends: true, test: { name: "son-yonetici", include: [LAST_ADMIN], sequence: { groupOrder: 1 } } },
    ],
  },
});
