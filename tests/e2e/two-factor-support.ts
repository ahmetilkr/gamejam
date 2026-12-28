import { expect, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { Secret, TOTP } from "otpauth";
import type { Database } from "@/db/client";
import * as s from "@/db/schema";

export const codeFor = (secret: string) => new TOTP({ secret: Secret.fromBase32(secret) }).generate();
/** Aynı kodun yeniden geçmemesi için 30 saniye beklemek yerine son kullanılan adımı geriye alır. */
export const passTime = (db: Database, userId: string) => db.update(s.twoFactorCredentials).set({ lastUsedStep: 0 }).where(eq(s.twoFactorCredentials.userId, userId));

export async function submitPassword(page: Page, email: string, password: string) {
  await page.goto("/giris");
  await page.getByLabel("E-posta").fill(email);
  await page.getByLabel("Şifre", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Giriş yap" }).click();
}

/** Kurulum sayfasındayken etkinleştirir; anahtarı ve kurtarma kodlarını döndürür. */
export async function enableTwoFactor(page: Page, password: string) {
  await page.getByLabel("Şifren").fill(password);
  await page.getByRole("button", { name: "Kurulumu başlat" }).click();
  const secret = (await page.getByTestId("totp-secret").innerText()).replaceAll(" ", "");
  const qr = page.getByRole("img", { name: /QR kod/ });
  await expect.poll(() => qr.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await page.getByLabel("Kod", { exact: true }).fill(codeFor(secret));
  await page.getByRole("button", { name: "Kodu doğrula ve aç" }).click();
  await expect(page.getByRole("heading", { name: "Kurtarma kodlarını sakla" })).toBeFocused();
  const codes = await page.getByRole("listitem").filter({ hasText: /^([A-Z2-7]{4}-){3}[A-Z2-7]{4}$/ }).allInnerTexts();
  expect(codes).toHaveLength(10);
  return { secret, codes };
}
