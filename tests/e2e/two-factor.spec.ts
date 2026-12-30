import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { createAccount } from "../setup/auth-fixtures";
import { openTestDatabase } from "../setup/test-database";
import { expectNoOverflow, signIn } from "./support";
import { codeFor, enableTwoFactor, passTime, submitPassword } from "./two-factor-support";

const { db, close } = openTestDatabase();
test.afterAll(close);

const expectAccessible = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  await expectNoOverflow(page);
};

test("iki aşamalı giriş açılır, girişte kod ister, kurtarma kodu bir kez geçer ve kapatılır", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const { user, password } = await createAccount(db);
  await page.setViewportSize({ width: 360, height: 740 });
  await submitPassword(page, user.email, password);
  await expect(page).toHaveURL(/\/panel/);
  await page.goto("/profil");
  await page.getByRole("link", { name: "İki aşamalı giriş" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "İki aşamalı giriş" })).toBeVisible();
  await expectAccessible(page);
  const { secret, codes } = await enableTwoFactor(page, password);
  await expectAccessible(page);
  await page.getByRole("button", { name: "Kodları sakladım" }).click();
  await expect(page.getByText("Kullanılmamış 10 kurtarma kodun var")).toBeVisible();
  await expect(page.getByText(codes[0])).toHaveCount(0);
  await expectAccessible(page);

  // Şifre tek başına hiçbir sayfayı açmaz.
  const second = await (await browser.newContext()).newPage();
  await submitPassword(second, user.email, password);
  await expect(second).toHaveURL(/\/giris\/kod$/);
  await expectAccessible(second);
  await second.goto("/panel");
  await expect(second).toHaveURL(/\/giris$/);
  await second.goto("/giris/kod");
  await second.getByLabel("6 haneli kod").fill("abcdef");
  await second.getByRole("button", { name: "Giriş yap" }).click();
  await expect(second.getByRole("alert").filter({ hasText: "Kod hatalı" })).toBeVisible();
  await passTime(db, user.id);
  await second.getByLabel("6 haneli kod").fill(codeFor(secret));
  await second.getByRole("button", { name: "Giriş yap" }).click();
  await expect(second).toHaveURL(/\/panel/);

  const third = await (await browser.newContext()).newPage();
  for (const isFirst of [true, false]) {
    await submitPassword(third, user.email, password);
    await third.getByText("Telefonun yanında değil mi?").click();
    await third.getByLabel("Kurtarma kodu").fill(codes[0].toLowerCase());
    await third.getByRole("button", { name: "Kurtarma koduyla gir" }).click();
    if (isFirst) {
      await expect(third).toHaveURL(/\/panel/);
      await third.getByRole("button", { name: "Çıkış yap" }).click();
      await expect(third).toHaveURL(/\/giris/);
    } else await expect(third.getByRole("alert").filter({ hasText: "Kod hatalı" })).toBeVisible();
  }

  await second.goto("/profil/iki-asamali");
  const off = second.locator("form").filter({ has: second.getByRole("button", { name: "İki aşamalı girişi kapat" }) });
  await off.getByLabel("Şifren").fill(password);
  await off.getByLabel("Kod", { exact: true }).fill(codes[1]);
  await off.getByRole("button", { name: "İki aşamalı girişi kapat" }).click();
  await expect(second.getByRole("button", { name: "Kurulumu başlat" })).toBeVisible();
  await submitPassword(third, user.email, password);
  await expect(third).toHaveURL(/\/panel/);
});

test("yönetici gerekçe yazarak sıfırlar; kişi yeniden yalnızca şifreyle girer", async ({ page, browser }) => {
  const { user, password } = await createAccount(db);
  const own = await (await browser.newContext()).newPage();
  await submitPassword(own, user.email, password);
  await expect(own).toHaveURL(/\/panel/);
  await own.goto("/profil/iki-asamali");
  await enableTwoFactor(own, password);

  await signIn(page, "admin");
  await page.goto(`/yonetim/kullanicilar?ara=${encodeURIComponent(user.email)}`);
  await expect(page.getByText("iki aşamalı giriş açık")).toBeVisible();
  await page.getByText("İki aşamalı girişi sıfırla").click();
  await page.getByLabel("Gerekçe").fill("Telefonunu kaybetti, kimliği yüz yüze doğrulandı");
  await page.getByRole("button", { name: /^Sıfırla/ }).click();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Evet" }).click();
  await expect(page.getByText("iki aşamalı giriş açık")).toHaveCount(0);

  await own.goto("/panel");
  await expect(own).toHaveURL(/\/giris/);
  await submitPassword(own, user.email, password);
  await expect(own).toHaveURL(/\/panel/);
  await own.goto("/bildirimler");
  await expect(own.getByRole("heading", { name: "İki aşamalı girişin sıfırlandı" })).toBeVisible();
});
