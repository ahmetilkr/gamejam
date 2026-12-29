import { randomUUID } from "node:crypto";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import type { Database } from "@/db/client";
import * as s from "@/db/schema";
import { deliverNextEmail } from "@/modules/email/delivery";
import { recordDeliveryMode } from "@/modules/email/delivery-mode";
import { createEmailSender } from "@/modules/email/sender";
import { createEvent } from "../setup/fixtures";
import { openTestDatabase } from "../setup/test-database";

const { db, close } = openTestDatabase();
/** Oturum açma isteyen küçük SMTP sunucusu; dışarı hiçbir şey göndermez. */
const received: string[] = [];
const server = createServer((socket) => {
  socket.write("220 deneme\r\n");
  let data: string | null = null;
  socket.on("data", (chunk) => {
    const text = chunk.toString();
    if (data !== null) {
      data += text;
      if (data.includes("\r\n.\r\n")) { received.push(data); data = null; socket.write("250 ok\r\n"); }
      return;
    }
    for (const line of text.split("\r\n").filter(Boolean)) {
      if (line.startsWith("EHLO")) socket.write("250-deneme\r\n250 AUTH PLAIN\r\n");
      else if (line.startsWith("AUTH")) socket.write("235 ok\r\n");
      else if (line === "DATA") { data = ""; socket.write("354 devam\r\n"); } else if (line === "QUIT") socket.end("221 bitti\r\n");
      else socket.write("250 ok\r\n");
    }
  });
  socket.on("error", () => {});
});
let storage = "";
beforeAll(async () => {
  server.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  storage = await mkdtemp(path.join(tmpdir(), "gamejam-posta-"));
});
afterAll(async () => { server.close(); await rm(storage, { recursive: true, force: true }); await close(); });

const env = () => ({ DATABASE_URL: "postgres://a:b@localhost/gamejam_dev", SMTP_HOST: "127.0.0.1", SMTP_PORT: (server.address() as AddressInfo).port, SMTP_USER: "jam@gmail.com", SMTP_PASSWORD: "x", EMAIL_FROM: undefined, STORAGE_DIR: storage });

it("gerçek gönderim açılınca eski kuyruk ve örnek adresler klasörde kalır, yalnızca yeni gerçek adrese gider", async () => {
  const event = await createEvent(db);
  const now = Date.now();
  const queue = async (recipient: string, minutes: number) => {
    const [row] = await db.insert(s.emailOutbox).values({ eventId: event.id, recipient, subject: "Deneme", body: "Metin", idempotencyKey: randomUUID(), createdAt: new Date(now + minutes * 60_000) }).returning();
    return row.id;
  };
  const old = await queue("eski@alan-adi.dev", -10);
  const sample = await queue("juri@example.test", 10);
  const real = await queue("yeni@alan-adi.dev", 10);
  const sender = createEmailSender(env(), new Date(now));
  while (await deliverNextEmail(db, sender, { eventId: event.id }));
  expect(await db.$count(s.emailOutbox, eq(s.emailOutbox.eventId, event.id))).toBe(3);
  expect((await db.select().from(s.emailOutbox).where(eq(s.emailOutbox.eventId, event.id))).map((r) => r.status)).toEqual(["sent", "sent", "sent"]);
  expect(received).toHaveLength(1);
  expect(received[0]).toContain("To: yeni@alan-adi.dev");
  expect(received[0]).toMatch(/From: .*<jam@gmail\.com>/);
  expect(received[0]).toContain(real);
  expect((await readdir(path.join(storage, "giden-e-postalar"))).sort()).toEqual([`${old}.eml`, `${sample}.eml`].sort());
});

it("hesap yazılmamışsa veya açılış anı bilinmiyorsa hiçbir ileti dışarı çıkmaz", async () => {
  const before = received.length;
  const email = { recipient: "kisi@alan-adi.dev", subject: "Deneme", body: "Metin", createdAt: new Date() };
  await createEmailSender({ ...env(), SMTP_USER: undefined, SMTP_PASSWORD: undefined }, new Date(0)).send({ ...email, id: "hesapsiz" });
  await createEmailSender(env(), null).send({ ...email, id: "ansiz" });
  await createEmailSender({ ...env(), DATABASE_URL: "postgres://a:b@localhost/gamejam_test" }, new Date(0)).send({ ...email, id: "test-veritabani" });
  expect(received).toHaveLength(before);
  expect(await readdir(path.join(storage, "giden-e-postalar"))).toEqual(expect.arrayContaining(["hesapsiz.eml", "ansiz.eml", "test-veritabani.eml"]));
});

it("testler .env dosyasındaki gerçek hesabı göremez", async () => {
  expect(process.env.TEST_DATABASE_URL).toBeDefined(); // .env bu süreçte okundu
  expect([process.env.SMTP_USER, process.env.SMTP_PASSWORD]).toEqual(["", ""]);
  const config = (await import("../../playwright.config")).default;
  const servers = [config.webServer!].flat();
  for (const { env: values } of servers) expect(values).toMatchObject({ SMTP_USER: "", SMTP_PASSWORD: "", DATABASE_URL: expect.stringMatching(/_test$/) });
});

it("açılış anı ilk SMTP'li başlatmada yazılır, sonrakilerde değişmez, klasöre dönünce silinir", async () => {
  const undo = new Error("geri al");
  await db.transaction(async (raw) => {
    const tx = raw as unknown as Database;
    expect(await recordDeliveryMode(tx, false)).toBeNull();
    expect(await recordDeliveryMode(tx, true)).toBeInstanceOf(Date);
    const past = new Date("2026-01-01T00:00:00Z");
    await tx.update(s.systemSettings).set({ realEmailSince: past });
    expect(await recordDeliveryMode(tx, true)).toEqual(past);
    expect(await recordDeliveryMode(tx, false)).toBeNull();
    throw undo;
  }).catch((error) => { if (error !== undo) throw error; });
});
