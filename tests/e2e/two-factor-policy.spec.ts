import { expect, test } from "@playwright/test";
import * as s from "@/db/schema";
import { createAccount } from "../setup/auth-fixtures";
import { createEvent } from "../setup/fixtures";
import { openTestDatabase } from "../setup/test-database";
import { enableTwoFactor, submitPassword } from "./two-factor-support";

// Ayar bütün hesapları etkiler; bu dosya diğer bütün testler bitince ayrı projede çalışır.
const { db, close } = openTestDatabase();
test.afterAll(async () => {
  await db.update(s.systemSettings).set({ requireStaffTwoFactor: false });
  await close();
});

test("yönetici zorunlu yapınca organizatör kurulumu bitirmeden ilerleyemez", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const [admin, organizer] = [await createAccount(db, { isSystemAdmin: true }), await createAccount(db)];
  await db.insert(s.eventRoles).values({ eventId: (await createEvent(db)).id, userId: organizer.user.id, role: "organizer" });
  await submitPassword(page, admin.user.email, admin.password);
  await expect(page).toHaveURL(/\/panel/);
  await page.goto("/yonetim/guvenlik");
  await page.getByRole("button", { name: "Zorunlu yap" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Önce kendi hesabında" })).toBeVisible();
  await page.getByRole("link", { name: "kendi hesabında aç" }).click();
  await enableTwoFactor(page, admin.password);
  await page.goto("/yonetim/guvenlik");
  await page.getByRole("button", { name: "Zorunlu yap" }).click();
  await expect(page.getByRole("button", { name: "Zorunluluğu kaldır" })).toBeVisible();

  const other = await (await browser.newContext()).newPage();
  await submitPassword(other, organizer.user.email, organizer.password);
  await expect(other).toHaveURL(/\/profil\/iki-asamali/);
  for (const path of ["/panel", "/profil", "/bildirimler"]) {
    await other.goto(path);
    await expect(other).toHaveURL(/\/profil\/iki-asamali/);
  }
  await enableTwoFactor(other, organizer.password);
  await other.getByRole("button", { name: "Kodları sakladım" }).click();
  await other.goto("/panel");
  await expect(other).toHaveURL(/\/panel/);

  await page.getByRole("button", { name: "Zorunluluğu kaldır" }).click();
  await expect(page.getByRole("button", { name: "Zorunlu yap" })).toBeVisible();
});
