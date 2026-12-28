import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { expectNoOverflow, localDateTime, signIn } from "./support";

test("yönetici etkinlik açar, temasını değiştirir, yayınlar ve herkes görür", async ({ page, browser }, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  /** Playwright görüntü alırken sayfaya stil ekler; içerik ilkesi onu engelleyince WebKit konsola yazar. Bu ileti uygulamanın değildir. */
  const screenshot = async (options: Parameters<typeof page.screenshot>[0]) => {
    const before = errors.length;
    await page.screenshot(options);
    await page.evaluate(() => 0);
    if (info.project.name === "webkit") errors.push(...errors.splice(before).filter((message) => !message.startsWith("Refused to apply a stylesheet")));
  };
  const name = `Ekran Jam ${process.env.E2E_RUN} ${info.project.name}`;
  await signIn(page, "admin");
  await page.getByRole("link", { name: "Etkinlik ekle" }).click();
  await page.getByLabel("Etkinlik adı").fill(name);
  await page.getByRole("button", { name: "Etkinliği ekle" }).click();
  await expect(page).toHaveURL(/\/etkinlikler\/[\w-]+\/genel/);
  const base = page.url().replace(/\/genel$/, "");
  const slug = (await page.getByRole("link", { name: "Ön izle" }).getAttribute("href"))!;

  await page.getByLabel("Açıklama").fill("Bir hafta sonunda oyun yapıyoruz.");
  await page.getByRole("button", { name: "Kaydet", exact: true }).click();
  await expect(page.getByText("Bilgiler kaydedildi.")).toBeVisible();
  await page.getByRole("button", { name: "Yayınla" }).click();
  await expect(page.getByText("Yayınlamadan önce başvuru tarihlerini gir.")).toBeVisible();

  await page.getByRole("link", { name: "Tarihler" }).click();
  const application = page.getByRole("group", { name: "Başvuru" });
  await application.getByLabel("Başlangıç").fill(localDateTime(-1));
  await page.getByRole("button", { name: "Tarihleri kaydet" }).click();
  await expect(page.getByText("Başlangıç ve bitişi birlikte gir.")).toBeVisible();
  await application.getByLabel("Bitiş").fill(localDateTime(48));
  await page.getByRole("button", { name: "Tarihleri kaydet" }).click();
  await expect(page.getByText("Tarihler kaydedildi.")).toBeVisible();

  await page.getByRole("link", { name: "Ayarlar" }).click();
  await page.getByLabel("Programcı", { exact: true }).fill("12");
  await page.getByRole("button", { name: "Ayarları kaydet" }).click();
  await expect(page.getByText("Ayarlar kaydedildi.")).toBeVisible();

  await page.getByRole("link", { name: "Tema", exact: true }).click();
  const accent = page.getByLabel("Vurgu");
  await accent.fill("#ffffff");
  await expect(page.getByText(/yeterince okunmuyor/).first()).toBeVisible();
  await accent.fill("#7a1f5c");
  await page.getByLabel("Yazı tipi").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Konum ve iletişim bölümünü yukarı taşı" }).click();
  await page.getByLabel("Kapak görseli").setInputFiles({ name: "kapak.png", mimeType: "image/png", buffer: Buffer.from("sahte") });
  await expect(page.getByText("Dosyanın içeriği uzantısıyla uyuşmuyor.")).toBeVisible();
  const image = await sharp({ create: { width: 1600, height: 700, channels: 3, background: "#c96f4a" } }).png().toBuffer();
  await page.getByLabel("Kapak görseli").setInputFiles({ name: "kapak.png", mimeType: "image/png", buffer: image });
  await expect(page.getByText(/kapak.png hazır/)).toBeVisible();
  await page.getByRole("button", { name: "Temayı kaydet" }).click();
  await expect(page.getByText("Tema kaydedildi.")).toBeVisible();
  await screenshot({ path: info.outputPath("tema.png"), fullPage: true });

  await page.goto(slug);
  await expect(page.getByText("Ön izleme. Bu sayfa henüz yayında değil")).toBeVisible();
  const visitor = await (await browser.newContext()).newPage();
  expect((await visitor.goto(slug))?.status()).toBe(404);

  await page.goto(`${base}/genel`);
  await page.getByRole("button", { name: "Yayınla" }).click();
  await expect(page.getByText("Etkinlik yayında.")).toBeVisible();
  expect((await visitor.goto(slug))?.status()).toBe(200);
  await expect(visitor.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(visitor.getByRole("timer")).toContainText("Başvuru bitimine kalan");
  expect(await visitor.locator("main img").first().evaluate((i: HTMLImageElement) => i.decode().then(() => i.naturalWidth))).toBeGreaterThan(0);
  await visitor.screenshot({ path: info.outputPath("etkinlik.png"), fullPage: true });
  expect((await visitor.request.get(`${slug}/takvim.ics`)).headers()["content-type"]).toContain("text/calendar");
  await visitor.setViewportSize({ width: 360, height: 740 });
  await expectNoOverflow(visitor);
  await visitor.goto("/");
  await expect(visitor.getByRole("link", { name })).toBeVisible();
  await visitor.close();
  expect(errors.filter((e) => !e.includes("422"))).toEqual([]); // 422: bilerek gönderilen sahte görsel
});

test("rolü olmayan kişi etkinlik yönetim adreslerinde 404 alır", async ({ page }) => {
  await signIn(page, "juri");
  await expect(page.getByRole("link", { name: "Etkinlik ekle" })).toHaveCount(0);
  for (const path of ["/yonetim/etkinlik-ekle", "/etkinlikler/00000000-0000-4000-8000-000000000000/ayarlar", "/etkinlikler/x/tema"]) {
    expect((await page.goto(path))?.status(), path).toBe(404);
  }
});
