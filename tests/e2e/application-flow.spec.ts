import { expect, test } from "@playwright/test";
import { and, eq } from "drizzle-orm";
import * as s from "@/db/schema";
import { saveSelectionCriteria } from "@/modules/applications/criteria";
import { adminActor, openEvent, PDF } from "../setup/application-fixtures";
import { lastEmail, randomPassword } from "../setup/auth-fixtures";
import { createDepartment } from "../setup/fixtures";
import { openTestDatabase } from "../setup/test-database";
import { accountEmail, expectNoOverflow, signIn, phoneOptions } from "./support";

const { db, close } = openTestDatabase();
test.afterAll(close);

test("aday telefondan başvurur, organizatör seçer, aday daveti kabul eder", async ({ browser }, info) => {
  const admin = await adminActor(db);
  const event = await openEvent(db, admin, { programmer: 1 });
  await saveSelectionCriteria(db, admin, event.id, [{ id: null, name: "Genel", minScore: 0, maxScore: 10, weight: 100 }]);
  const [organizer] = await db.select().from(s.users).where(eq(s.users.email, accountEmail("organizator")));
  await db.insert(s.eventRoles).values({ eventId: event.id, userId: organizer.id, role: "organizer" });
  const department = await createDepartment(db);
  const email = `mobil-${process.env.E2E_RUN}-${info.project.name}@ogr.example.test`;
  const linkFor = async (subject: string) => /https?:\S+/.exec((await lastEmail(db, email, `${subject}: ${event.name}`)).body)![0];

  const phone = await (await browser.newContext(phoneOptions(browser))).newPage();
  const errors: string[] = [];
  phone.on("pageerror", (e) => errors.push(e.message));
  await phone.goto(`/etkinlik/${event.slug}`);
  await phone.getByRole("link", { name: "Başvur", exact: true }).click();
  await phone.getByRole("button", { name: "Başvuruyu gönder" }).click();
  await expect(phone.getByText("Bu alan zorunlu.").first()).toBeVisible();
  await phone.getByLabel("Ad soyad").fill("Çağla Şükrü Işık");
  await phone.getByLabel("Öğrenci numarası").fill("202012345678");
  await phone.getByLabel("Üniversite e-postası").fill(email);
  await phone.getByLabel("Telefon").fill("0555 555 55 55");
  await phone.getByLabel("Fakülte veya yüksekokul ve bölüm").selectOption(department.id);
  await phone.getByLabel("Sınıf").selectOption("2");
  await phone.getByLabel("Genel not ortalaması").fill("3,25");
  await phone.getByRole("radio", { name: /Programcı/ }).check({ force: true });
  const card = phone.getByRole("complementary", { name: "Oyuncu kartın" });
  await expect(card).toContainText("Çağla Şükrü Işık");
  await expect(card).toContainText("Programcı");
  // Karakter yalnızca kartta görünür, formla gönderilmez.
  await phone.getByRole("radio", { name: "Gözlüklü" }).check({ force: true });
  expect(await phone.locator("main form").evaluate((form) => new FormData(form as HTMLFormElement).has("karakter"))).toBe(false);
  await phone.getByLabel("Transkript").setInputFiles({ name: "transkript.pdf", mimeType: "application/pdf", buffer: PDF });
  await expect(phone.getByText(/transkript.pdf hazır/)).toBeVisible();
  await phone.getByLabel(/Aydınlatma metnini/).check();
  await expect(phone.getByText("Bu alan zorunlu.")).toHaveCount(0);
  await expectNoOverflow(phone);
  await phone.screenshot({ path: info.outputPath("basvuru-mobil.png"), fullPage: true });
  await phone.getByRole("button", { name: "Başvuruyu gönder" }).click();
  await expect(phone.getByRole("heading", { name: "Bir adım kaldı" })).toBeVisible();

  await phone.goto(await linkFor("Başvurunu doğrula"));
  await phone.getByRole("button", { name: "Doğrula ve aç" }).click();
  await expect(phone.getByRole("heading", { name: "Başvurun alındı" })).toBeVisible();
  await phone.getByLabel("Sınıf").selectOption("3");
  await phone.getByRole("button", { name: "Başvuruyu güncelle" }).click();
  await expect(phone.getByText("Başvurun güncellendi.")).toBeVisible();

  const desk = await (await browser.newContext()).newPage();
  desk.on("pageerror", (e) => errors.push(e.message));
  await signIn(desk, "organizator");
  await desk.getByRole("link", { name: `Aç: ${event.name}` }).click();
  await desk.getByRole("link", { name: /^Başvuru (Bitti|Şimdi|Sırada)/ }).click();
  await desk.getByRole("link", { name: /^Başvurular(?!a)/ }).click();
  await desk.screenshot({ path: info.outputPath("basvurular.png"), fullPage: true });
  await desk.getByRole("link", { name: "Çağla Şükrü Işık" }).click();
  await desk.getByRole("button", { name: "Öğrenciliği onayla" }).click();
  await expect(desk.getByText("Öğrencilik onaylandı.")).toBeVisible();
  const [download] = await Promise.all([desk.waitForEvent("download"), desk.getByRole("link", { name: /transkript.pdf indir/ }).click()]);
  expect(download.suggestedFilename()).toBe("transkript.pdf");
  await desk.getByLabel(/^Genel/).fill("8");
  await desk.getByRole("button", { name: "Puanımı kaydet" }).click();
  await expect(desk.getByText("80", { exact: true })).toBeVisible();
  await desk.screenshot({ path: info.outputPath("basvuru-detay.png"), fullPage: true });
  const csv = await desk.request.get(`/etkinlikler/${event.id}/basvurular/disa-aktar`);
  expect(await csv.text()).toContain("Çağla Şükrü Işık");
  expect((await phone.request.get(`/etkinlikler/${event.id}/basvurular/disa-aktar`)).status()).toBe(404);

  await desk.getByRole("link", { name: /^Kabul (Bitti|Şimdi|Sırada)/ }).click();
  await desk.getByRole("button", { name: "Listeyi kur: Programcı" }).click();
  await expect(desk.getByText("1 aday sıralandı: 1 asil, 0 yedek.")).toBeVisible();
  await phone.goto("/basvurum");
  await expect(phone.getByRole("heading", { name: "Başvurun alındı" })).toBeVisible(); // duyurulmadan sonuç görünmez
  await desk.getByRole("button", { name: "Sonuçları duyur" }).click();
  await desk.getByRole("button", { name: "Evet" }).click();
  await expect(desk.getByText(/Sonuçlar duyuruldu, 1 davet/)).toBeVisible();
  await desk.screenshot({ path: info.outputPath("kabul.png"), fullPage: true });
  await desk.getByRole("link", { name: "Kaynaklar", exact: true }).click();
  await desk.getByRole("link", { name: "E-postalar" }).click();
  await expect(desk.getByText(`Kabul edildin: ${event.name}`)).toBeVisible();

  const password = randomPassword();
  await phone.goto(await linkFor("Kabul edildin"));
  await phone.getByLabel("Yeni şifre", { exact: true }).fill(password);
  await phone.getByLabel(/tekrar/i).fill(password);
  await phone.getByRole("button", { name: /şifre/i }).click();
  await phone.getByLabel("E-posta").fill(email);
  await phone.getByLabel("Şifre", { exact: true }).fill(password);
  await phone.getByRole("button", { name: "Giriş yap" }).click();
  await phone.getByRole("button", { name: "Katılıyorum" }).click();
  await expect(phone.getByText("Katılımın onaylandı. Hoş geldin!")).toBeVisible();
  await expect(phone.getByText(/Katılımcı/)).toBeVisible();
  expect(await db.$count(s.participants, eq(s.participants.eventId, event.id))).toBe(1);
  expect(await db.$count(s.auditLogs, and(eq(s.auditLogs.eventId, event.id), eq(s.auditLogs.action, "transcript.viewed")))).toBe(1);
  expect(errors).toEqual([]);
});

test("form alanı, kriter ve e-posta metni ekrandan değişir", async ({ page }) => {
  const event = await openEvent(db, await adminActor(db));
  await signIn(page, "admin");
  await page.goto(`/etkinlikler/${event.id}/basvuru-formu`);
  await page.getByRole("button", { name: "Alan ekle" }).click();
  await page.getByRole("textbox", { name: "6. alan: Soru" }).fill("Tişört bedeni");
  await page.getByRole("combobox", { name: "6. alan: Tür" }).selectOption("single_choice");
  await page.getByRole("textbox", { name: /6. alan: Seçenekler/ }).fill("S\nM\nL");
  await page.getByRole("button", { name: "Formu kaydet" }).click();
  await expect(page.getByText("Başvuru formu kaydedildi.")).toBeVisible();
  await page.getByRole("button", { name: "Kriter ekle" }).click();
  await page.getByRole("textbox", { name: "1. kriter: Kriter" }).fill("Portfolyo");
  await page.getByRole("spinbutton", { name: /Ağırlık/ }).fill("60");
  // Odak iletiyle aynı anda taşınmalı; sonradan taşınırsa kullanıcının o arada yazdığı kaybolur.
  const focusedWithMessage = page.evaluate(() => new Promise<boolean>((resolve) => {
    new MutationObserver((_, observer) => {
      const message = document.querySelector("form [role=alert]");
      if (!message) return;
      observer.disconnect();
      resolve(document.activeElement === message);
    }).observe(document.body, { childList: true, subtree: true });
  }));
  await page.getByRole("button", { name: "Kriterleri kaydet" }).click();
  await expect(page.getByText("Ağırlıkların toplamı 100 olmalı. Şu an 60.")).toBeVisible();
  expect(await focusedWithMessage).toBe(true);
  await page.getByRole("spinbutton", { name: /Ağırlık/ }).fill("100");
  await page.getByRole("button", { name: "Kriterleri kaydet" }).click();
  await expect(page.getByText("Değerlendirme kriterleri kaydedildi.")).toBeVisible();
  await page.goto(`/etkinlik/${event.slug}/basvur`);
  await expect(page.getByLabel("Tişört bedeni (isteğe bağlı)")).toBeVisible();
  await page.goto(`/etkinlikler/${event.id}/e-postalar`);
  await page.getByText("Kabul ve davet").click();
  const form = page.locator("details[open]");
  await form.getByLabel("Konu").fill("Aramıza hoş geldin");
  await form.getByRole("button", { name: "Metni kaydet" }).click();
  await expect(page.getByText("(değiştirildi)")).toBeVisible();
});
