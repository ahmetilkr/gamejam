import { expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import * as s from "@/db/schema";
import { adminActor, hours, openEvent } from "../setup/application-fixtures";
import { setJam } from "../setup/jam-fixtures";
import { openTestDatabase } from "../setup/test-database";
import { zipOf } from "../setup/zip";
import { accountEmail, expectNoOverflow, localDateTime, signIn, phoneOptions } from "./support";

const { db, close } = openTestDatabase();
test.afterAll(close);

// Oyun, ana sayfaya ve çerezlere ulaşmayı dener; sonuçları kendi sayfasına yazar.
const GAME = `<!doctype html><p id="durum">bekliyor</p><script src="oyun.js"></script>`;
const script = (appUrl: string) => `
const attempt = (name, fn) => { try { fn(); return name + ":acik"; } catch { return name + ":kapali"; } };
const results = [attempt("cerez", () => { document.cookie = "a=1"; }), attempt("depo", () => localStorage.length), attempt("ana-sayfa", () => parent.document.body)];
fetch(document.referrer || "${appUrl}/panel", { credentials: "include" }).then(() => "ag:acik", () => "ag:kapali").then((net) => { document.getElementById("durum").textContent = [...results, net].join(" "); });`;

test("takım kurulur, HTML5 oyun teslim edilir, puanlanır, oylanır ve sonuç açıklanır", async ({ browser, baseURL }, info) => {
  test.setTimeout(120_000);
  const admin = await adminActor(db);
  const event = await openEvent(db, admin);
  const base = `/etkinlikler/${event.id}`;
  const userOf = async (name: Parameters<typeof accountEmail>[0]) => (await db.select().from(s.users).where(eq(s.users.email, accountEmail(name))))[0].id;
  await db.insert(s.eventRoles).values([{ eventId: event.id, userId: await userOf("organizator"), role: "organizer" }, { eventId: event.id, userId: await userOf("juri"), role: "jury" }]);
  for (const [name, category] of [["katilimci", "programmer"], ["katilimci2", "programmer"], ["tasarimci", "designer"]] as const) {
    const userId = await userOf(name);
    await db.insert(s.eventRoles).values({ eventId: event.id, userId, role: "participant" });
    await db.insert(s.participants).values({ eventId: event.id, userId, category });
  }
  await db.update(s.eventSettings).set({ teamCount: 1, programmersPerTeam: 2, designersPerTeam: 1 }).where(eq(s.eventSettings.eventId, event.id));
  await setJam(db, admin, event.id, -5, 5);

  const desk = await (await browser.newContext()).newPage();
  await signIn(desk, "organizator");
  await desk.goto(`${base}/girdiler`);
  await desk.getByLabel("Kavram").fill("1");
  await desk.getByLabel("Renk").fill("1");
  await desk.getByLabel("Son gün").fill(localDateTime(5));
  await desk.getByRole("button", { name: "Ayarları kaydet" }).click();
  await expect(desk.getByText("Girdi ayarları kaydedildi.")).toBeVisible();

  const player = await (await browser.newContext(phoneOptions(browser))).newPage();
  await signIn(player, "katilimci");
  await player.goto(`${base}/girdiler`);
  await player.getByLabel("Kavram").fill("yankı");
  await player.getByLabel("Renk", { exact: true }).fill("#1a7f5a");
  await player.getByRole("button", { name: "Girdilerimi kaydet" }).click();
  await expect(player.getByText("Girdilerin kaydedildi.")).toBeVisible();
  await expectNoOverflow(player);

  await desk.reload();
  await expect(desk.getByText("1 / 3 katılımcı tamamladı.")).toBeVisible();
  await expect(desk.getByText("yankı")).toHaveCount(0);
  await desk.goto(`${base}/takimlar`);
  await desk.getByRole("button", { name: "Ön izleme üret" }).click();
  await desk.getByRole("button", { name: "Bu takımları kur" }).click();
  await expect(desk.getByRole("heading", { name: "1 takım" })).toBeVisible();
  await desk.screenshot({ path: info.outputPath("takimlar.png"), fullPage: true });
  await desk.goto(`${base}/yarisma`);
  await desk.getByLabel("Tema", { exact: true }).fill("Yankılanan orman");
  await desk.getByLabel("Açıklanma zamanı").fill(localDateTime(1));
  await desk.getByRole("button", { name: "Temayı kaydet" }).click();
  await expect(desk.getByText(/Yalnızca organizatörler görüyor/)).toBeVisible();

  // Erken bakan katılımcıya tema ne ekranda ne de sayfanın verisinde gelir.
  const early = await player.goto(`${base}/yarisma`);
  expect(await early!.text()).not.toContain("Yankılanan orman");
  await player.getByRole("link", { name: "Takımımın çalışma alanı" }).click();
  await expect(player.getByText("yankı")).toBeVisible();
  await player.getByLabel("Yeni görev").fill("Ana menü");
  await player.getByRole("button", { name: "Görev ekle" }).click();
  await expect(player.getByText("Görev kaydedildi.")).toBeVisible();
  await expectNoOverflow(player);
  await player.screenshot({ path: info.outputPath("calisma-alani-mobil.png"), fullPage: true });
  await player.getByRole("link", { name: "Oyunu düzenle ve teslim et" }).click();
  await player.getByLabel("Oyunun adı").fill("Yankı");
  await player.getByLabel("Açıklama", { exact: true }).fill("Sesinle yol bulduğun kısa bir oyun.");
  await player.getByLabel("Nasıl oynanır").fill("Ok tuşlarıyla yürü.");
  await player.getByLabel("Tür").fill("Macera");
  await player.getByLabel("Oyun motoru").fill("Phaser");
  await player.getByLabel("Kapak görseli").setInputFiles({ name: "kapak.png", mimeType: "image/png", buffer: await sharp({ create: { width: 1280, height: 720, channels: 3, background: "#1a7f5a" } }).png().toBuffer() });
  await expect(player.getByText(/kapak.png hazır/)).toBeVisible();
  await player.getByRole("button", { name: "Bilgileri kaydet" }).click();
  await expect(player.getByText("Oyun bilgileri kaydedildi.")).toBeVisible();
  await player.getByLabel("Oyun dosyası (ZIP)").setInputFiles({ name: "yanki.zip", mimeType: "application/zip", buffer: zipOf([["index.html", GAME], ["oyun.js", script(baseURL!)]]) });
  await expect(player.getByText(/yanki.zip hazır/)).toBeVisible();
  await player.getByLabel("Tarayıcıda oynanır (HTML5)").check();
  await player.getByRole("button", { name: "Sürümü teslim et" }).click();
  await expect(player.getByText("1. sürüm teslim edildi.")).toBeVisible();
  await expectNoOverflow(player);

  await setJam(db, admin, event.id, -5, -0.01);
  await desk.goto(`${base}/juri`);
  await desk.getByRole("button", { name: "Kriter ekle" }).click();
  await desk.getByLabel("1. kriter: Kriter").fill("Oynanış");
  await desk.getByLabel("1. kriter: Ağırlık (%)").fill("90");
  await desk.getByRole("button", { name: "Kriterleri kaydet" }).click();
  await expect(desk.getByText(/toplamı 100 olmalı\. |toplamı .*90/).last()).toBeVisible();
  await desk.getByLabel("1. kriter: Ağırlık (%)").fill("100");
  await desk.getByRole("button", { name: "Kriterleri kaydet" }).click();
  await expect(desk.getByText("Jüri kriterleri kaydedildi.")).toBeVisible();

  const jury = await (await browser.newContext()).newPage();
  await signIn(jury, "juri");
  await jury.goto(`${base}/degerlendirme`);
  await jury.getByRole("link", { name: "Yankı" }).click();
  // Tek basış kutuyu doldurur; ara değer kutuya yazılır.
  await jury.getByRole("button", { name: "8 puan: Oynanış" }).click();
  await expect(jury.getByRole("spinbutton", { name: "Oynanış" })).toHaveValue("8");
  await jury.getByRole("spinbutton", { name: "Oynanış" }).fill("8.5");
  await jury.getByLabel("Takıma geri bildirim").fill("Ses tasarımı çok iyi.");
  await jury.getByRole("button", { name: "Taslağı kaydet" }).click();
  await expect(jury.getByText("Taslak kaydedildi.")).toBeVisible();
  await jury.getByRole("button", { name: "Değerlendirmeyi gönder" }).click();
  await jury.getByRole("button", { name: "Evet, gönder" }).click();
  await expect(jury.getByText(/tarihinde gönderdin/)).toBeVisible();

  await desk.goto(`${base}/yarisma`);
  await desk.getByRole("button", { name: "Yankı yayınla" }).click();
  await expect(desk.getByText("Oyun yayınlandı.")).toBeVisible();
  await desk.screenshot({ path: info.outputPath("yarisma.png"), fullPage: true });

  // Ziyaretçi oyunu oynar; oyun ana sayfaya, çerezlere ve ağa erişemez.
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`/etkinlik/${event.slug}`);
  await visitor.getByRole("link", { name: "Oyunları gör" }).click();
  await visitor.getByRole("link", { name: /Yankı/ }).click();
  await visitor.getByRole("button", { name: "Tarayıcıda oyna" }).click();
  const frame = visitor.locator("iframe");
  expect(await frame.getAttribute("sandbox")).toBe("allow-scripts allow-pointer-lock");
  await expect(visitor.frameLocator("iframe").locator("#durum")).toHaveText("cerez:kapali depo:kapali ana-sayfa:kapali ag:kapali");
  await visitor.screenshot({ path: info.outputPath("oyun.png"), fullPage: true });
  // Oyun adresi iframe dışında açılsa da belge izole kalır.
  await visitor.goto((await frame.getAttribute("src"))!);
  await expect(visitor.locator("#durum")).toContainText("cerez:kapali");

  await db.update(s.eventSettings).set({ publicVoteStartsAt: hours(-1), publicVoteEndsAt: hours(1) }).where(eq(s.eventSettings.eventId, event.id));
  const [game] = await db.select().from(s.games).where(eq(s.games.eventId, event.id));
  await visitor.goto(`/oyun/${game.slug}`);
  await expect(visitor.getByText(/Oy vermek için/)).toBeVisible();
  await signIn(visitor, "izleyici");
  await visitor.goto(`/oyun/${game.slug}`);
  await visitor.getByRole("button", { name: "Bu oyuna oy ver" }).click();
  await expect(visitor.getByText("Oyunu bu oyuna verdin.")).toBeVisible();
  await visitor.goto(`/etkinlik/${event.slug}/sonuclar`);
  await expect(visitor.getByText("Sonuçlar henüz açıklanmadı.")).toBeVisible();

  await db.update(s.eventSettings).set({ publicVoteEndsAt: hours(-0.01) }).where(eq(s.eventSettings.eventId, event.id));
  await desk.goto(`${base}/juri`);
  await desk.getByRole("button", { name: "Sonuçları hesapla" }).click();
  await expect(desk.getByText("Sonuçlar hesaplandı. Henüz kimse göremez.")).toBeVisible();
  await desk.screenshot({ path: info.outputPath("juri.png"), fullPage: true });
  await desk.getByRole("button", { name: "Açıklamayı onayla" }).click();
  await desk.getByRole("button", { name: "Evet" }).click();
  await expect(desk.getByText(/açıklandı ve kilitlendi/)).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByText("85", { exact: true })).toBeVisible();
  await expect(visitor.getByText("1 oy", { exact: true })).toBeVisible();
  await visitor.screenshot({ path: info.outputPath("sonuclar.png"), fullPage: true });
  await player.goto(`${base}/takimlar`);
  await player.getByRole("link", { name: "Takımımın çalışma alanı" }).click();
  await expect(player.getByText("Ses tasarımı çok iyi.")).toBeVisible();
});
