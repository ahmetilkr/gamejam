import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { expectNoOverflow, phoneOptions } from "./support";

test("atari makinesindeki oyun klavyeyle açılır, oynanır ve Esc ile kapanır", async ({ page }) => {
  await page.goto("/");
  const play = page.getByRole("button", { name: "Oyna", exact: true });
  await play.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Dövüş oyunu" });
  await expect(dialog.getByRole("heading", { name: "Hangi rolle oynayacaksın?" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /Programcı/ })).toBeFocused();
  // Oyun açıkken arkadaki sayfaya ulaşılamaz.
  await expect(page.locator("[inert]").getByRole("link", { name: "Arşiv" })).toHaveCount(1);
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations.map((v) => v.id)).toEqual([]);
  await page.keyboard.press("Enter");
  const characters = dialog.getByRole("radiogroup", { name: "Karakterler" });
  await expect(characters.getByRole("radio")).toHaveCount(10);
  await expect(characters.getByRole("radio", { checked: true })).toBeFocused();
  await characters.getByRole("radio", { name: "Gözlüklü" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(characters.getByRole("radio", { name: "Sakallı" })).toBeChecked();
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations.map((v) => v.id)).toEqual([]);
  await page.keyboard.press("Enter");
  await expect(dialog.locator('[data-side="1"]')).toHaveAttribute("data-fighter", "sakal");
  await expect(dialog.getByText("Raunt 1")).toBeVisible();
  await expect(dialog.getByText("Dövüş!")).toBeVisible();
  await page.keyboard.press("KeyA");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(play).toBeFocused();
  await expect(page.locator("[inert]")).toHaveCount(0);
});

test("telefonda dokunmatik düğmelerle oynanır, sayfa taşmaz", async ({ browser }) => {
  const context = await browser.newContext(phoneOptions(browser));
  const page = await context.newPage();
  await page.goto("/");
  await expectNoOverflow(page);
  await page.getByRole("button", { name: "Oyna", exact: true }).tap();
  await page.getByRole("button", { name: /Tasarımcı/ }).tap();
  const beanie = page.getByRole("radiogroup", { name: "Karakterler" }).locator("label", { hasText: "Bereli" });
  await beanie.tap();
  await page.getByRole("button", { name: "Dövüşe başla" }).tap();
  await expect(page.locator('[data-side="0"]')).toHaveAttribute("data-fighter", "bere");
  await page.getByRole("button", { name: "Vuruş", exact: true }).tap();
  await page.getByRole("button", { name: "Oyundan çık", exact: true }).tap();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await context.close();
});

test("site koyu açılır, görünüm düğmesi seçimi saklar, durdur düğmesi ve hareketi azaltma ayarı çalışır", async ({ browser }) => {
  const context = await browser.newContext({ colorScheme: "light", reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.getByRole("button", { name: /^Başlat/ })).toBeVisible();
  await page.getByRole("button", { name: /^Başlat/ }).click();
  await expect(page.getByRole("button", { name: /^Durdur/ })).toBeVisible();
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const view = page.getByLabel("Görünüm", { exact: true });
  await expect(view).toHaveValue("dark");
  const dark = await background();
  await page.getByRole("button", { name: "Açık görünüm" }).click();
  await expect.poll(background).not.toBe(dark);
  await expect(view).toHaveValue("light");
  await page.reload();
  expect(await background()).not.toBe(dark);
  // Cihazın ayarı da seçilebilir; bu cihaz açık görünümde.
  await page.getByRole("button", { name: "Koyu görünüm" }).click();
  await expect.poll(background).toBe(dark);
  await view.selectOption("device");
  await expect.poll(background).not.toBe(dark);
  await context.close();
});
