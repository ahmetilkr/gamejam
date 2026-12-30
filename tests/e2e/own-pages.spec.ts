import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { and, eq, isNull } from "drizzle-orm";
import * as s from "@/db/schema";
import { adminActor, openEvent } from "../setup/application-fixtures";
import { createAccount } from "../setup/auth-fixtures";
import { openTestDatabase } from "../setup/test-database";
import { expectNoOverflow, phoneOptions } from "./support";
import { submitPassword } from "./two-factor-support";

const { db, close } = openTestDatabase();
test.afterAll(close);

const expectAccessible = async (page: Page) => expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations.map((v) => v.id)).toEqual([]);

async function openAccount(page: Page) {
  const { user, password } = await createAccount(db);
  await submitPassword(page, user.email, password);
  await expect(page).toHaveURL(/\/panel/);
  return user;
}

test("bildirim seçilince büyüğü açılır ve okunmuş olur; mevsim resmi kutusuna kırpılmadan oturur", async ({ page, browser }) => {
  const user = await openAccount(page);
  const event = await openEvent(db, await adminActor(db));
  await db.insert(s.eventRoles).values({ eventId: event.id, userId: user.id, role: "participant" });
  await db.insert(s.notifications).values([
    { userId: user.id, type: "team", content: { title: "Takımın belli oldu", body: "Çalışma alanınız açıldı.", href: `/etkinlikler/${event.id}` }, createdAt: new Date(Date.now() - 60_000) },
    { userId: user.id, type: "announcement", content: { title: "Program değişti", body: "Açılış saat onda." } },
  ]);
  await page.goto("/bildirimler");
  const unread = () => db.$count(s.notifications, and(eq(s.notifications.userId, user.id), isNull(s.notifications.readAt)));
  await expect(page.getByRole("heading", { level: 2, name: "Program değişti" })).toBeVisible();
  expect(await unread()).toBe(2);

  await page.getByRole("button", { name: /^Takımın belli oldu.*yeni$/ }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Takımın belli oldu" })).toBeVisible();
  await expect.poll(unread).toBe(1);
  await expect(page.getByRole("link", { name: "Bildirimler (1)" })).toBeVisible();
  await expectAccessible(page);

  const context = await browser.newContext({ ...phoneOptions(browser), storageState: await page.context().storageState() });
  const phone = await context.newPage();
  await phone.goto("/bildirimler");
  for (const view of [page, phone]) {
    const picture = await view.getByTestId("bildirim-resmi").evaluate((e) => {
      const { width, height } = e.getBoundingClientRect();
      const { backgroundSize, backgroundRepeat, backgroundImage } = getComputedStyle(e);
      return { ratio: width / height, isFilled: width === e.parentElement!.clientWidth, backgroundSize, backgroundRepeat, hasImage: backgroundImage.startsWith("url(") };
    });
    expect(picture).toMatchObject({ isFilled: true, backgroundSize: "100% 100%", backgroundRepeat: "no-repeat", hasImage: true });
    expect(picture.ratio).toBeCloseTo(16 / 9, 1);
    await expectNoOverflow(view);
  }
  await phone.getByRole("button", { name: /^Takımın belli oldu/ }).first().click();
  await expect(phone.getByRole("heading", { level: 2, name: "Takımın belli oldu" })).toBeInViewport();
  await context.close();

  await page.getByRole("button", { name: "Takımın belli oldu: aç" }).click();
  await expect(page).toHaveURL(new RegExp(`/etkinlikler/${event.id}`));
});

test("profilde sokaktan seçilen karakter üst çubukta da değişir, yenilemede kalır ve telefonda görünür", async ({ page, browser }) => {
  const user = await openAccount(page);
  await page.goto("/profil");
  await expect(page.getByRole("heading", { level: 1, name: user.fullName })).toBeVisible();
  const row = page.getByRole("radiogroup", { name: "Karakterini sokaktan seç." });
  await expect(row.getByRole("radio")).toHaveCount(10);
  await row.getByRole("radio", { name: "Beyaz saçlı" }).check();
  await page.reload();
  await expect(row.getByRole("radio", { name: "Beyaz saçlı" })).toBeChecked();
  await page.getByRole("button", { name: "Karakterini seç" }).click();
  await expect(page.getByRole("dialog").getByRole("radio", { name: "Beyaz saçlı" })).toBeChecked();
  await page.getByRole("dialog").getByRole("button", { name: "Tamam" }).click();
  await expectAccessible(page);

  const context = await browser.newContext({ ...phoneOptions(browser), storageState: await page.context().storageState() });
  const phone = await context.newPage();
  await phone.goto("/profil");
  await expect(phone.getByRole("radiogroup").getByRole("radio", { name: "Beyaz saçlı" })).toBeInViewport({ ratio: 0.9 });
  await expectNoOverflow(phone);
  await context.close();
});
