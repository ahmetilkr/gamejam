import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { accountEmail, expectNoOverflow, signIn } from "./support";

test("giriş formu atari makinesindedir: şifre gösterilir, yanlış şifre iletisi çıkar, doğru şifre panele götürür", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/giris");
  const password = page.getByLabel("Şifre", { exact: true });
  await page.getByLabel("E-posta").fill(accountEmail("katilimci"));
  await password.fill("yanlis-bir-sifre");
  const reveal = page.getByRole("button", { name: "Göster" });
  await reveal.click();
  await expect(password).toHaveAttribute("type", "text");
  await reveal.click();
  await expect(password).toHaveAttribute("type", "password");
  const submit = page.getByRole("button", { name: "Giriş yap" });
  await expect(submit).toBeInViewport({ ratio: 1 });
  await submit.click();
  await expect(page.getByRole("alert").filter({ hasText: /şifre/i })).toBeVisible();
  await expect(submit).toHaveText("Giriş yap");
  await signIn(page, "katilimci");
});

test("hesap sayfaları telefonda ve açık görünümde taşmaz, erişilebilirdir", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "gorunum", value: "light", url: baseURL! }]);
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 740 });
    for (const path of ["/giris", "/kayit", "/sifremi-unuttum", "/sifre-belirle"]) {
      await page.goto(path);
      const submit = page.locator("main form > button[type=submit], main a.button").first();
      const link = page.locator("main p a").last();
      await submit.scrollIntoViewIfNeeded();
      const button = (await submit.boundingBox())!;
      expect(button.height).toBeGreaterThanOrEqual(44);
      expect(button.x).toBeGreaterThanOrEqual(0);
      expect(button.x + button.width).toBeLessThanOrEqual(width);
      if (path !== "/sifre-belirle") await link.click({ trial: true });
      await expectNoOverflow(page);
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      expect(violations.map((v) => v.id)).toEqual([]);
    }
  }
});
