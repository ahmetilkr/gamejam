import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import * as s from "@/db/schema";
import { adminActor, hours, verifiedApplicant } from "../setup/application-fixtures";
import { jam, setJam, submittedGame } from "../setup/jam-fixtures";
import { setGamePublished } from "@/modules/games/games";
import { openTestDatabase } from "../setup/test-database";
import { accountEmail, expectNoOverflow, signIn, phoneOptions } from "./support";

const { db, close } = openTestDatabase();
test.afterAll(close);

test("organizatör raporları indirir, etkinlik arşivlenir ve ziyaretçi arşivde bulur", async ({ browser }, info) => {
  test.setTimeout(120_000);
  const admin = await adminActor(db);
  const { event, teams } = await jam(db, admin, 3);
  await verifiedApplicant(db, admin, event.id, { fullName: "Gizli Aday" });
  await verifiedApplicant(db, admin, event.id, { category: "designer", gradeYear: 2 });
  const names = ["Gece Treni", "Kayıp Fener", "Buz Yolu"];
  const games = [];
  for (const [i, t] of teams.entries()) games.push(await submittedGame(db, t.actor, t.team.id, `${names[i]} ${event.id.slice(0, 8)}`));
  await setJam(db, admin, event.id, -5, -0.001);
  for (const g of games) await setGamePublished(db, admin, g.id, true);
  await db.insert(s.jamTopics).values({ eventId: event.id, topic: "Işığın Sesi", revealAt: hours(-4) });
  await db.insert(s.eventResults).values(games.map((g, i) => ({ eventId: event.id, gameId: g.id, finalScore: String(92.5 - i * 8), rank: i + 1 })));
  await db.update(s.eventSettings).set({ resultsAnnouncedAt: hours(-1) }).where(eq(s.eventSettings.eventId, event.id));
  await db.update(s.events).set({ description: "Üç günlük kampın ardından 48 saatlik yarışma.", location: "Muğla" }).where(eq(s.events.id, event.id));
  await db.insert(s.eventThemes).values({ eventId: event.id, colors: { background: "#10231c", surface: "#183429", text: "#f4f7ef", accent: "#f2c14e" } })
    .onConflictDoUpdate({ target: s.eventThemes.eventId, set: { colors: { background: "#10231c", surface: "#183429", text: "#f4f7ef", accent: "#f2c14e" } } });
  for (const [key, role] of [["organizator", "organizer"], ["juri", "jury"]] as const) {
    const [user] = await db.select().from(s.users).where(eq(s.users.email, accountEmail(key)));
    await db.insert(s.eventRoles).values({ eventId: event.id, userId: user.id, role });
  }
  const desk = await (await browser.newContext()).newPage();
  const jury = await (await browser.newContext()).newPage();
  const visitor = await (await browser.newContext(phoneOptions(browser))).newPage();
  await Promise.all([signIn(desk, "organizator"), signIn(jury, "juri")]);

  await desk.goto(`/etkinlikler/${event.id}/genel`);
  await desk.goto(`/etkinlikler/${event.id}/raporlar`);
  await expect(desk.getByRole("heading", { name: "Programcı ve tasarımcı" })).toBeVisible();
  await expect(desk.getByRole("table").filter({ hasText: names[0] }).first()).toBeVisible();
  await desk.screenshot({ path: info.outputPath("raporlar.png"), fullPage: true });
  await desk.getByLabel("Kategori").selectOption("designer");
  await desk.getByRole("button", { name: "Başvuruları süz" }).click();
  await expect(desk).toHaveURL(/kategori=designer/);
  await expect(desk.locator("dl").getByText("1", { exact: true })).toBeVisible();
  const download = async (link: string) => {
    const [file] = await Promise.all([desk.waitForEvent("download"), desk.getByRole("link", { name: link }).click()]);
    return readFile(await file.path());
  };
  expect((await download("Excel indir")).subarray(0, 2).toString()).toBe("PK");
  const pdf = await download("PDF indir");
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  await (await import("node:fs/promises")).writeFile(info.outputPath("rapor.pdf"), pdf);
  expect((await download("Sonuçlar CSV indir")).toString("utf8")).toContain(names[0]);
  await desk.goto("/karsilastirma");
  await expect(desk.getByRole("rowheader", { name: `${event.name} (2027)` }).first()).toBeVisible();
  await desk.screenshot({ path: info.outputPath("karsilastirma.png"), fullPage: true });
  // Jüri rapor sayfasını da dosyasını da açamaz.
  for (const path of [`/etkinlikler/${event.id}/raporlar`, `/etkinlikler/${event.id}/raporlar/disa-aktar?tur=xlsx`, "/karsilastirma", "/karsilastirma/disa-aktar?tur=csv"]) expect((await jury.request.get(path)).status()).toBe(404);

  await desk.goto(`/etkinlikler/${event.id}/genel`);
  await desk.getByRole("button", { name: "Arşivle" }).click();
  await desk.getByRole("button", { name: "Evet" }).click();
  await expect(desk.getByText(/rşivlen/).first()).toBeVisible();

  await visitor.goto("/arsiv");
  await visitor.getByLabel("Etkinlik, tema, oyun veya takım").fill(`GECE TRENİ ${event.id.slice(0, 8)}`);
  await visitor.getByRole("button", { name: "Ara", exact: true }).click();
  await expect(visitor).toHaveURL(/\?/); // sonuç sayfası yüklenmeden ölçülmesin
  await expect(visitor.getByRole("link", { name: event.name })).toBeVisible();
  await expectNoOverflow(visitor);
  await visitor.screenshot({ path: info.outputPath("arsiv-mobil.png"), fullPage: true });
  // Kartuş klavyeyle de takılır; animasyon bitince televizyon yeniden açılır.
  const cartridge = visitor.getByRole("list", { name: "Etkinlik kartuşları" }).getByRole("button");
  await cartridge.focus();
  await visitor.keyboard.press("Enter");
  await expect(visitor.locator("[data-off]")).toHaveCount(1);
  await expect(visitor.locator("[data-off]")).toHaveCount(0);
  await expect(cartridge).toHaveAttribute("aria-pressed", "true");
  await visitor.getByRole("link", { name: event.name }).click();
  await expect(visitor.getByRole("heading", { level: 1, name: event.name })).toBeVisible();
  await expect(visitor.getByText("Işığın Sesi")).toBeVisible();
  await expect(visitor.getByRole("heading", { name: "Sonuçlar ve ödüller" })).toBeVisible();
  await expect(visitor.getByText("Gizli Aday")).toHaveCount(0);
  await expectNoOverflow(visitor);
  await visitor.screenshot({ path: info.outputPath("arsiv-sayfa-mobil.png"), fullPage: true });
  await visitor.setViewportSize({ width: 1280, height: 800 });
  await visitor.screenshot({ path: info.outputPath("arsiv-sayfa.png"), fullPage: true });
});
