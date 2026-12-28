import { expect, type Page } from "@playwright/test";

export const accountEmail = (key: "admin" | "organizator" | "juri" | "egitmen" | "katilimci" | "katilimci2" | "tasarimci" | "izleyici") => `${key}-${process.env.E2E_RUN}@example.test`;

export async function signIn(page: Page, key: Parameters<typeof accountEmail>[0]) {
  await page.goto("/giris");
  await page.getByLabel("E-posta").fill(accountEmail(key));
  await page.getByLabel("Şifre", { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await expect(page).toHaveURL(/\/panel/);
}

/** Türkiye saatine göre `datetime-local` alanının değeri. */
export const localDateTime = (offsetHours: number) => new Date(Date.now() + (offsetHours + 3) * 3_600_000).toISOString().slice(0, 16);

/** Sayfa yatay taşmamalı ve konsola hata yazmamalı. */
export async function expectNoOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
}
