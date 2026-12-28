import { createServer } from "node:net";
import type { AddressInfo } from "node:net";
import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as s from "@/db/schema";
import { expireInvitation, listOwnInvitations, remindInvitation, respondToInvitation } from "@/modules/admissions/invitations";
import { announceSelection, buildSelectionList, decideManually } from "@/modules/admissions/selection";
import { setPasswordWithLink } from "@/modules/auth/account-links";
import type { Actor } from "@/modules/auth/authorization";
import { deliverNextEmail, MAX_EMAIL_ATTEMPTS } from "@/modules/email/delivery";
import { listEventEmails, retryFailedEmails } from "@/modules/email/outbox";
import { createSmtpSender } from "@/modules/email/sender";
import { listTemplates, saveTemplate } from "@/modules/email/templates";
import { enqueueJob, runNextJob, type JobHandlers } from "@/modules/jobs/queue";
import { adminActor, hours, openEvent, verifiedApplicant } from "../setup/application-fixtures";
import { actorWithRole, APP_URL, lastEmail, openSession, randomPassword } from "../setup/auth-fixtures";
import { openTestDatabase } from "../setup/test-database";

const { db, close } = openTestDatabase();
let admin: Actor;
beforeAll(async () => { admin = await adminActor(db); });
afterAll(close);

type Event = Awaited<ReturnType<typeof openEvent>>;
const quota = async (eventId: string) =>
  (await db.select().from(s.eventQuotas).where(and(eq(s.eventQuotas.eventId, eventId), eq(s.eventQuotas.category, "programmer"))))[0];
const statusOf = async (id: string) => (await db.select({ status: s.applications.status }).from(s.applications).where(eq(s.applications.id, id)))[0].status;
const invitationOf = async (applicationId: string) =>
  (await db.select().from(s.invitations).where(eq(s.invitations.applicationId, applicationId)).orderBy(sql`created_at desc`))[0];
/** Aday şifresini e-postadaki bağlantıyla belirler ve giriş yapar. */
async function activate(email: string, event: Event) {
  const token = /token=([\w-]+)/.exec((await lastEmail(db, email, `Kabul edildin: ${event.name}`)).body)![1];
  await setPasswordWithLink(db, { token, password: randomPassword() });
  const [user] = await db.select().from(s.users).where(eq(s.users.email, email));
  return (await openSession(db, user.id)).actor;
}
async function announced(scores: number[], capacity = 2, waitlist = 10) {
  const event = await openEvent(db, admin, { programmer: capacity });
  const applicants = [];
  for (const score of scores) applicants.push(await verifiedApplicant(db, admin, event.id, { score }));
  await buildSelectionList(db, admin, event.id, "programmer", waitlist);
  await announceSelection(db, admin, event.id, APP_URL);
  return { event, applicants };
}

describe("seçim", () => {
  it("puan sırasıyla asil ve yedek listeyi kurar; gerekçeli elle karar korunur", async () => {
    const event = await openEvent(db, admin, { programmer: 2 });
    const [a, b, c, d] = [
      await verifiedApplicant(db, admin, event.id, { score: 90 }), await verifiedApplicant(db, admin, event.id, { score: 80 }),
      await verifiedApplicant(db, admin, event.id, { score: 70 }), await verifiedApplicant(db, admin, event.id, { score: 60 }),
    ];
    const unverified = await verifiedApplicant(db, admin, event.id, { score: 99, studentVerifiedAt: null, studentVerifiedBy: null });
    await buildSelectionList(db, admin, event.id, "programmer", 1);
    expect(await Promise.all([a, b, c, d, unverified].map((x) => statusOf(x.id)))).toEqual(["selected", "selected", "waitlisted", "rejected", "submitted"]);
    await decideManually(db, admin, d.id, { outcome: "selected", reason: "Tasarım ekibini tamamlıyor" }, APP_URL);
    await buildSelectionList(db, admin, event.id, "programmer", 1);
    expect(await Promise.all([a, b, c, d].map((x) => statusOf(x.id)))).toEqual(["selected", "waitlisted", "rejected", "selected"]);
    await expect(db.insert(s.selectionDecisions).values({ applicationId: a.id, outcome: "rejected", isManual: true, decidedBy: admin.userId, supersededAt: new Date() })).rejects.toThrow();
    const { actor: jury } = await actorWithRole(db, event.id, "jury");
    await expect(announceSelection(db, jury, event.id, APP_URL)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("duyuruda hesap açar, davet ve sonuç e-postalarını kuyruğa yazar; ikinci duyuruyu reddeder", async () => {
    const { event, applicants: [a, b, c] } = await announced([90, 80, 70]);
    expect((await quota(event.id)).filled).toBe(2);
    expect((await lastEmail(db, a.email, `Kabul edildin: ${event.name}`)).body).toContain("/sifre-belirle?token=");
    expect((await lastEmail(db, c.email, `Yedek listedesin: ${event.name}`)).body).toContain("1. sıradasın");
    expect(await db.$count(s.users, eq(s.users.email, b.email))).toBe(1);
    expect(await db.$count(s.users, eq(s.users.email, c.email))).toBe(0);
    await expect(announceSelection(db, admin, event.id, APP_URL)).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("davet cevabı", () => {
  it("onayda katılımcı kaydı ve rol açılır; başkası cevaplayamaz, ikinci cevap reddedilir", async () => {
    const { event, applicants: [a, b] } = await announced([90, 80]);
    const [actorA, actorB] = [await activate(a.email, event), await activate(b.email, event)];
    const invitation = await invitationOf(a.id);
    expect((await listOwnInvitations(db, actorA)).map((i) => i.id)).toEqual([invitation.id]);
    await expect(respondToInvitation(db, actorB, invitation.id, true, APP_URL)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await respondToInvitation(db, actorA, invitation.id, true, APP_URL);
    await expect(respondToInvitation(db, actorA, invitation.id, false, APP_URL)).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await db.$count(s.participants, and(eq(s.participants.eventId, event.id), eq(s.participants.userId, actorA.userId)))).toBe(1);
    expect((await quota(event.id)).filled).toBe(2);
  });

  it("ret ve süre dolumu yeri sıradaki yedeğe geçirir; kontenjan hiç aşılmaz", async () => {
    const { event, applicants: [a, b, c, d] } = await announced([90, 80, 70, 60]);
    await respondToInvitation(db, await activate(a.email, event), (await invitationOf(a.id)).id, false, APP_URL);
    expect(await statusOf(c.id)).toBe("selected");
    const invitation = await invitationOf(b.id);
    await expireInvitation(db, invitation.id, APP_URL); // süresi dolmadıysa bir şey değişmez
    expect((await invitationOf(b.id)).status).toBe("pending");
    await db.update(s.invitations).set({ expiresAt: hours(-1) }).where(eq(s.invitations.id, invitation.id));
    await expect(respondToInvitation(db, await activate(b.email, event), invitation.id, true, APP_URL)).rejects.toMatchObject({ code: "CLOSED" });
    await Promise.all([expireInvitation(db, invitation.id, APP_URL), expireInvitation(db, invitation.id, APP_URL)]);
    expect((await invitationOf(b.id)).status).toBe("expired");
    expect(await statusOf(d.id)).toBe("selected");
    expect((await quota(event.id)).filled).toBe(2);
    await remindInvitation(db, (await invitationOf(d.id)).id, APP_URL);
    expect((await lastEmail(db, d.email, `Cevabını bekliyoruz: ${event.name}`)).body).toContain("/sifre-belirle?token=");
  });

  it("son yer için aynı anda verilen iki kabul kontenjanı aşmaz (26.02)", async () => {
    const event = await openEvent(db, admin, { programmer: 1 });
    await db.update(s.eventSettings).set({ quotaHeldOn: "acceptance" }).where(eq(s.eventSettings.eventId, event.id));
    const [a, b] = [await verifiedApplicant(db, admin, event.id, { score: 90 }), await verifiedApplicant(db, admin, event.id, { score: 80 })];
    await decideManually(db, admin, b.id, { outcome: "selected", reason: "Deneme" }, APP_URL);
    await decideManually(db, admin, a.id, { outcome: "selected", reason: "Deneme" }, APP_URL);
    await announceSelection(db, admin, event.id, APP_URL);
    const actors = [await activate(a.email, event), await activate(b.email, event)];
    const ids = [(await invitationOf(a.id)).id, (await invitationOf(b.id)).id];
    const results = await Promise.allSettled(actors.map((actor, i) => respondToInvitation(db, actor, ids[i], true, APP_URL)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.find((r) => r.status === "rejected")).toMatchObject({ reason: { code: "QUOTA_FULL" } });
    expect(await db.$count(s.participants, eq(s.participants.eventId, event.id))).toBe(1);

    // Kontenjan davette doluyorsa iki organizatörün eş zamanlı kararı da sınırı aşamaz.
    const other = await openEvent(db, admin, { programmer: 1 });
    const list = [await verifiedApplicant(db, admin, other.id), await verifiedApplicant(db, admin, other.id)];
    await db.update(s.eventSettings).set({ selectionAnnouncedAt: new Date() }).where(eq(s.eventSettings.eventId, other.id));
    const decisions = await Promise.allSettled(list.map((x) => decideManually(db, admin, x.id, { outcome: "selected", reason: "Son yer" }, APP_URL)));
    expect(decisions.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await quota(other.id)).filled).toBe(1);
  });
});

describe("e-posta kuyruğu", () => {
  it("gönderim hatasında kabul kaydı durur, ileti yeniden denenir ve tükenince elle gönderilir (26.04)", async () => {
    const { event, applicants: [a] } = await announced([90], 1);
    const filter = { eventId: event.id };
    const broken = { send: async () => { throw Object.assign(new Error("Alıcı reddedildi: biri@example.test"), { responseCode: 451 }); } };
    expect(await deliverNextEmail(db, broken, filter)).toBe("retry");
    expect(await statusOf(a.id)).toBe("selected");
    expect((await invitationOf(a.id)).status).toBe("pending");
    expect(await deliverNextEmail(db, broken, filter)).toBeNull(); // bekleme süresi dolmadan denenmez
    for (let i = 1; i < MAX_EMAIL_ATTEMPTS; i++) {
      await db.update(s.emailOutbox).set({ nextAttemptAt: hours(-1) }).where(eq(s.emailOutbox.eventId, event.id));
      await deliverNextEmail(db, broken, filter);
    }
    const [failed] = (await listEventEmails(db, admin, event.id, { page: 1 })).rows;
    expect(failed).toMatchObject({ status: "failed", attempts: MAX_EMAIL_ATTEMPTS });
    expect(failed.lastError).toContain("451");
    expect(failed.lastError).not.toContain("biri@");
    await retryFailedEmails(db, admin, event.id, failed.id);

    // Gerçek SMTP konuşmasıyla gönderim.
    let received = "";
    const server = createServer((socket) => {
      socket.write("220 test\r\n");
      let inData = false;
      socket.on("data", (chunk) => {
        const text = chunk.toString();
        if (inData) { received += text; if (received.includes("\r\n.\r\n")) { inData = false; socket.write("250 ok\r\n"); } return; }
        for (const line of text.split("\r\n").filter(Boolean)) {
          if (line === "DATA") { inData = true; socket.write("354 devam\r\n"); } else if (line === "QUIT") socket.end("221 hosca kal\r\n"); else socket.write("250 ok\r\n");
        }
      });
      socket.on("error", () => {});
    }).listen(0, "127.0.0.1");
    await new Promise((r) => server.once("listening", r));
    const smtp = createSmtpSender(`smtp://127.0.0.1:${(server.address() as AddressInfo).port}/?ignoreTLS=true`, "jam@example.test");
    expect(await deliverNextEmail(db, smtp, filter)).toBe("sent");
    server.close();
    expect(received).toContain(`To: ${a.email}`);
    expect((await listEventEmails(db, admin, event.id, { page: 1 })).rows[0].status).toBe("sent");
  });

  it("aynı iletiyi iki çalışan birlikte göndermez", async () => {
    const { event } = await announced([90, 80, 70]);
    const sent: string[] = [];
    const sender = { send: async ({ id }: { id: string }) => { await new Promise((r) => setTimeout(r, 20)); sent.push(id); } };
    const worker = async () => { while (await deliverNextEmail(db, sender, { eventId: event.id })); };
    await Promise.all([worker(), worker(), worker()]);
    expect(sent).toHaveLength(3);
    expect(new Set(sent).size).toBe(3);
  });

  it("şablon değişikliği yalnızca o etkinliği etkiler; bilinmeyen alan ve eksik bağlantı reddedilir", async () => {
    const [event, other] = [await openEvent(db, admin), await openEvent(db, admin)];
    const { actor: organizer } = await actorWithRole(db, event.id, "organizer");
    const key = "invitation" as const;
    await expect(saveTemplate(db, organizer, event.id, { key, subject: "x", body: "{{sifre}} {{baglanti}}" })).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(saveTemplate(db, organizer, event.id, { key, subject: "x", body: "bağlantı yok" })).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(saveTemplate(db, organizer, other.id, { key, subject: "x", body: "{{baglanti}}" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await saveTemplate(db, organizer, event.id, { key, subject: "Hoş geldin {{ad}}", body: "{{baglanti}}" });
    const a = await verifiedApplicant(db, admin, event.id, { score: 90, fullName: "Ada {{baglanti}}" });
    await buildSelectionList(db, admin, event.id, "programmer", 0);
    await announceSelection(db, admin, event.id, APP_URL);
    expect(await lastEmail(db, a.email, "Hoş geldin Ada {{baglanti}}")).toBeDefined(); // değerin içindeki yer tutucu işlenmez
    expect((await listTemplates(db, admin, other.id)).find((t) => t.key === key)?.isCustom).toBe(false);
  });
});

describe("iş kuyruğu", () => {
  it("aynı anahtarlı işi bir kez çalıştırır, hatalı işi sonra yeniden dener", async () => {
    const runs: string[] = [];
    const handlers = { "application.remind": async ({ eventId }: { eventId: string }) => { runs.push(eventId); if (eventId === "bozuk") throw new Error("x"); } } as unknown as JobHandlers;
    const key = `test:${crypto.randomUUID()}`;
    await db.delete(s.jobs).where(sql`run_at <= now()`);
    // Kuyruk ortaktır; başka test dosyalarının aynı anda yazdığı işlerden önce sıraya girsinler.
    const first = new Date("2020-01-01");
    await enqueueJob(db, "application.remind", { eventId: "a" }, { key, runAt: first });
    await enqueueJob(db, "application.remind", { eventId: "a" }, { key, runAt: first });
    await enqueueJob(db, "application.remind", { eventId: "bozuk" }, { key: `${key}:2`, runAt: first });
    await enqueueJob(db, "application.remind", { eventId: "gelecek" }, { key: `${key}:3`, runAt: hours(5) });
    await Promise.all([runNextJob(db, handlers), runNextJob(db, handlers), runNextJob(db, handlers)]);
    expect(runs.sort()).toEqual(["a", "bozuk"]);
    const [failed] = await db.select().from(s.jobs).where(eq(s.jobs.idempotencyKey, `${key}:2`));
    expect(failed).toMatchObject({ status: "pending", attempts: 1 });
    expect(failed.runAt.getTime()).toBeGreaterThan(Date.now());
  });
});
