import { expect, test } from "@playwright/test";
import { adminActor, openEvent } from "../setup/application-fixtures";
import * as s from "@/db/schema";
import { eq } from "drizzle-orm";
import { openTestDatabase } from "../setup/test-database";
import { accountEmail, expectNoOverflow, phoneOptions, signIn } from "./support";

const { db, close } = openTestDatabase();
test.afterAll(close);

async function eventForOrganizer() {
  const event = await openEvent(db, await adminActor(db));
  const [user] = await db.select().from(s.users).where(eq(s.users.email, accountEmail("organizator")));
  await db.insert(s.eventRoles).values({ eventId: event.id, userId: user.id, role: "organizer" });
  return event;
}

test("sokakta karakter ileri düz yürür, geriye giderken döner, varınca yeniden öne bakar", async ({ page }) => {
  const event = await eventForOrganizer();
  await signIn(page, "organizator");
  // Paneldeki satırda yedi durağın yedi ağacı vardır; süren durak yazıyla da söylenir.
  const row = page.getByRole("listitem").filter({ has: page.getByRole("heading", { level: 3, name: event.name }) });
  await expect(row).toContainText("Şu an: Başvuru");
  await expect(row.locator("ol > li")).toHaveCount(7);
  await expect(row.locator('ol > li[data-state="now"]')).toHaveText("Başvuru");
  await page.getByRole("link", { name: `Aç: ${event.name}` }).click();
  await expect(page.getByRole("heading", { level: 1, name: event.name })).toBeVisible();
  const street = page.getByRole("navigation", { name: "Etkinliğin durakları" });
  const walker = page.getByTestId("yuruyen");
  // Geçiş kısa sürer; yön, tıklama anında kaydedilir.
  await walker.evaluate((element) => {
    const seen: string[] = [];
    (window as unknown as { seen: string[] }).seen = seen;
    new MutationObserver(() => seen.push(`${element.dataset.walking ?? "durdu"} ${getComputedStyle(element).transform.startsWith("matrix(-1") ? "sola" : "sağa"}`)).observe(element, { attributeFilter: ["data-walking"] });
  });
  const seen = () => page.evaluate(() => (window as unknown as { seen: string[] }).seen);

  await street.getByRole("link", { name: /^Yayın/ }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Yayın" })).toBeVisible();
  await expect.poll(seen).toEqual(["right sağa", "durdu sağa"]);
  await street.getByRole("link", { name: /^Kamp/ }).click();
  await expect(page).toHaveURL(/durak=kamp/);
  await expect.poll(seen).toEqual(["right sağa", "durdu sağa", "left sola", "durdu sağa"]);

  // İç sayfada durak doğrudan ilk sayfasını açar, karakter yolda kalmaz.
  await page.getByRole("link", { name: "Program", exact: true }).click();
  await expect(page).toHaveURL(/\/program$/);
  await street.getByRole("link", { name: /^Takımlar/ }).click();
  await expect(page).toHaveURL(/\/takimlar$/);
  await expect(street.getByRole("link", { name: /^Takımlar/ })).toHaveAttribute("aria-current", "true");
  await page.getByRole("link", { name: "Sokağa dön" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Takımlar" })).toBeVisible();
});

test("animasyon durdurulunca karakter yürümeden yerine geçer; seçilen karakter yenilemede kalır", async ({ page }) => {
  const event = await eventForOrganizer();
  await signIn(page, "organizator");
  await page.goto(`/etkinlikler/${event.id}`);
  await page.getByRole("button", { name: "Durdur, animasyonlar" }).click();
  await page.getByRole("navigation", { name: "Etkinliğin durakları" }).getByRole("link", { name: /^Yayın/ }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Yayın" })).toBeVisible();
  expect(await page.getByTestId("yuruyen").evaluate((e) => e.getAnimations().length + Number("walking" in e.dataset))).toBe(0);

  await page.getByRole("button", { name: "Karakterini seç" }).click();
  const dialog = page.getByRole("dialog", { name: "Karakterini seç" });
  await expect(dialog.getByRole("radio")).toHaveCount(10);
  await dialog.getByRole("radio", { checked: true }).focus();
  await page.keyboard.press("ArrowRight");
  const chosen = await dialog.getByRole("radio", { checked: true }).getAttribute("value");
  await dialog.getByRole("button", { name: "Tamam" }).click();
  await expect(page.getByRole("button", { name: "Karakterini seç" })).toBeFocused();
  await page.reload();
  await page.getByRole("button", { name: "Karakterini seç" }).click();
  await expect(dialog.getByRole("radio", { checked: true })).toHaveAttribute("value", chosen!);
});

test("telefonda sokak kendi içinde kayar ve seçili durak görünür", async ({ browser }) => {
  const event = await eventForOrganizer();
  const page = await (await browser.newContext(phoneOptions(browser))).newPage();
  await signIn(page, "organizator");
  await expectNoOverflow(page);
  await page.goto(`/etkinlikler/${event.id}?durak=yayin`);
  await expectNoOverflow(page);
  await expect(page.getByRole("navigation", { name: "Etkinliğin durakları" }).getByRole("link", { name: /^Yayın/ })).toBeInViewport({ ratio: 0.9 });
});
