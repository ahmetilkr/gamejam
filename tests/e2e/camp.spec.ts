import { expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import jsQR from "jsqr";
import sharp from "sharp";
import * as s from "@/db/schema";
import { adminActor, openEvent, PDF } from "../setup/application-fixtures";
import { openTestDatabase } from "../setup/test-database";
import { accountEmail, expectNoOverflow, localDateTime, signIn, phoneOptions } from "./support";

const { db, close } = openTestDatabase();
test.afterAll(close);

test("eğitim planlanır, QR ile yoklama alınır, süre onaylanıp ödenir", async ({ browser }, info) => {
  const admin = await adminActor(db);
  const event = await openEvent(db, admin);
  const userOf = async (name: Parameters<typeof accountEmail>[0]) => (await db.select().from(s.users).where(eq(s.users.email, accountEmail(name))))[0];
  const [organizer, instructor, student] = [await userOf("organizator"), await userOf("egitmen"), await userOf("katilimci")];
  await db.insert(s.eventRoles).values([
    { eventId: event.id, userId: organizer.id, role: "organizer" }, { eventId: event.id, userId: instructor.id, role: "instructor" }, { eventId: event.id, userId: student.id, role: "participant" },
  ]);
  await db.insert(s.participants).values({ eventId: event.id, userId: student.id, category: "programmer" });
  const base = `/etkinlikler/${event.id}`;

  const desk = await (await browser.newContext()).newPage();
  await signIn(desk, "organizator");
  await desk.goto(`${base}/egitimler/yeni`);
  await desk.getByLabel("Başlık").fill("Unity'ye giriş");
  await desk.getByLabel(new RegExp(instructor.fullName)).check();
  await desk.getByRole("button", { name: "Eğitimi oluştur" }).click();
  await desk.getByLabel("Başlangıç").fill(localDateTime(-10 / 60));
  await desk.getByLabel("Konum").fill("D-201");
  await desk.getByRole("button", { name: "Oturum ekle" }).click();
  await expect(desk.getByText("Oturum kaydedildi.")).toBeVisible();
  const trainingUrl = desk.url();
  await desk.goto(`${base}/hakedis`);
  await desk.getByLabel("Kişi ve görev").selectOption({ index: 1 });
  await desk.getByLabel("Ücret (TL)").fill("400");
  await desk.getByLabel("Geçerlilik başlangıcı").fill("2026-01-01");
  await desk.getByRole("button", { name: "Tarifeyi kaydet" }).click();
  await expect(desk.getByText("Tarife kaydedildi.")).toBeVisible();

  const teacher = await (await browser.newContext()).newPage();
  await signIn(teacher, "egitmen");
  await teacher.goto(trainingUrl);
  await teacher.getByText("Materyal ekle").click();
  await teacher.getByLabel("Tür").selectOption("presentation");
  await teacher.getByLabel("Başlık").fill("Ders sunumu");
  await teacher.getByLabel("Dosya").setInputFiles({ name: "sunum.pdf", mimeType: "application/pdf", buffer: PDF });
  await expect(teacher.getByText(/sunum.pdf hazır/)).toBeVisible();
  await teacher.getByRole("button", { name: "Materyali ekle" }).click();
  await expect(teacher.getByText("Materyal eklendi.")).toBeVisible();
  await teacher.getByRole("link", { name: "Yoklama" }).click();
  await teacher.getByRole("link", { name: "QR kodu göster" }).click();
  const image = teacher.getByAltText("Yoklama QR kodu");
  await expect(image).toBeVisible();
  await teacher.screenshot({ path: info.outputPath("qr.png") });

  const phone = await (await browser.newContext(phoneOptions(browser))).newPage();
  await signIn(phone, "katilimci");
  // Ekrandaki görsel gerçekten çözülür; telefon, kameranın okuyacağı adrese gider.
  const svg = Buffer.from((await image.getAttribute("src"))!.split(",")[1], "base64");
  const { data, info: size } = await sharp(svg).resize(600, 600).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const link = jsQR(new Uint8ClampedArray(data), size.width, size.height)!.data;
  const [session] = await db.select().from(s.trainingSessions).where(eq(s.trainingSessions.eventId, event.id));
  const path = new URL(link).pathname;
  expect(path).toMatch(/^\/yoklama\/[\w-]{43}$/);
  await phone.goto(path);
  await phone.getByRole("button", { name: "Buradayım" }).click();
  await expect(phone.getByText("Unity'ye giriş: yoklaman alındı.")).toBeVisible();
  await phone.getByRole("button", { name: "Buradayım" }).click();
  await expect(phone.getByText("Bu oturumdaki yoklaman zaten alınmış.")).toBeVisible();
  await phone.goto(trainingUrl);
  await phone.getByLabel("Sorun").fill("Sunumu nereden indiririm?");
  await phone.getByRole("button", { name: "Soruyu gönder" }).click();
  await expect(phone.getByText("Sorun eğitmene iletildi.")).toBeVisible();
  await expectNoOverflow(phone);
  await phone.screenshot({ path: info.outputPath("egitim-mobil.png"), fullPage: true });
  for (const page of ["program", "devam", "egitimler"]) { await phone.goto(`${base}/${page}`); await expectNoOverflow(phone); }
  expect((await phone.goto(`${base}/hakedis`))!.status()).toBe(404);
  expect((await phone.goto(`${base}/oturumlar/${session.id}`))!.status()).toBe(404);

  await teacher.goto("/bildirimler");
  await teacher.getByRole("listitem").getByRole("button", { name: /^Yeni soru: Unity'ye giriş/ }).click();
  await teacher.getByRole("button", { name: "Yeni soru: Unity'ye giriş: aç" }).click();
  await teacher.getByLabel("Cevabın").fill("Bu sayfadan.");
  await teacher.getByRole("button", { name: "Cevapla" }).click();
  await expect(teacher.getByText("Cevabın eklendi.")).toBeVisible();
  await teacher.goto(`${base}/hakedis`);
  await teacher.getByLabel("Gerçekleşen dakika").fill("60");
  await teacher.getByRole("button", { name: "Süremi bildir" }).click();
  await expect(teacher.getByText("Süren kaydedildi, onay bekliyor.")).toBeVisible();

  await desk.reload();
  await desk.getByRole("button", { name: "Süreyi onayla" }).click();
  await expect(desk.getByText("Süre onaylandı, hakediş hesaplandı.")).toBeVisible();
  await desk.getByText("İşlemler").click();
  await desk.getByRole("button", { name: "Hakedişi onayla" }).click();
  await expect(desk.getByText("Hakediş onaylandı.")).toBeVisible();
  await desk.getByRole("button", { name: "Ödendi olarak işaretle" }).click();
  await expect(desk.getByText("Ödeme kaydedildi.")).toBeVisible();
  await desk.screenshot({ path: info.outputPath("hakedis.png"), fullPage: true });
  await desk.goto(`${base}/program`);
  await desk.screenshot({ path: info.outputPath("program.png"), fullPage: true });
});
