import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Database, Transaction } from "@/db/client";
import {
  applications, eventRoles, events, eventSettings, invitations, participants, selectionDecisions, users,
} from "@/db/schema";
import { AppError } from "@/lib/errors";
import { formatDateTime } from "@/lib/labels";
import { writeAudit } from "../audit/audit-log";
import { createAccountLink } from "../auth/account-links";
import type { Actor } from "../auth/authorization";
import { queueTemplateEmail } from "../email/templates";
import { lockEditableEvent } from "../events/event-guard";
import { enqueueJob } from "../jobs/queue";
import { releaseSeat, reserveSeat, takesSeatAt } from "./seats";

type Application = typeof applications.$inferSelect;
type Invitation = typeof invitations.$inferSelect;
type Settings = typeof eventSettings.$inferSelect;

export async function getSettings(tx: Transaction, eventId: string) {
  const [settings] = await tx.select().from(eventSettings).where(eq(eventSettings.eventId, eventId));
  if (!settings) throw new AppError("CONFLICT", "Etkinliğin ayarları eksik.");
  return settings;
}

/** Hesap yoksa açılır. Kişi şifresini e-postadaki süreli bağlantıyla kendisi belirler (05.1, 05.3). */
async function ensureAccount(tx: Transaction, application: Application) {
  await tx.insert(users).values({ email: application.email, fullName: application.fullName, phone: application.phone }).onConflictDoNothing();
  const [user] = await tx.select().from(users).where(sql`lower(${users.email}) = lower(${application.email})`);
  return user;
}

/** Şifresi olmayan kişiye şifre belirleme, olana panel bağlantısı gider. */
async function invitationLink(tx: Transaction, user: { id: string; passwordHash: string | null }, expiresAt: Date, appUrl: string) {
  if (user.passwordHash) return new URL("/panel", appUrl).toString();
  const minutes = Math.max(30, Math.ceil((expiresAt.getTime() - Date.now()) / 60_000));
  return (await createAccountLink(tx, user.id, "account_activation", appUrl, minutes)).url;
}

/** Kontenjan kilidi burada alınır: son yer için iki eş zamanlı davetten yalnızca biri başarılı olur (26.02). */
export async function createInvitation(tx: Transaction, application: Application, settings: Settings, actorId: string | null, appUrl: string) {
  const event = await lockEditableEvent(tx, application.eventId);
  const holdsSeat = takesSeatAt("invitation", settings);
  if (holdsSeat) await reserveSeat(tx, application.eventId, application.category);
  const expiresAt = new Date(Date.now() + settings.invitationResponseHours * 3_600_000);
  const [invitation] = await tx.insert(invitations).values({ applicationId: application.id, holdsSeat, expiresAt }).returning();
  const user = await ensureAccount(tx, application);
  await queueTemplateEmail(tx, {
    key: "invitation", eventId: application.eventId, recipient: application.email, idempotencyKey: `invitation:${invitation.id}`,
    variables: { ad: application.fullName, etkinlik: event.name, son_tarih: formatDateTime(expiresAt), baglanti: await invitationLink(tx, user, expiresAt, appUrl) },
  });
  await enqueueJob(tx, "invitation.expire", { invitationId: invitation.id }, { runAt: expiresAt, key: `invitation.expire:${invitation.id}` });
  await enqueueJob(tx, "invitation.remind", { invitationId: invitation.id }, {
    runAt: new Date(Date.now() + settings.invitationResponseHours * 0.66 * 3_600_000), key: `invitation.remind:${invitation.id}`,
  });
  await writeAudit(tx, { actorId, eventId: application.eventId, action: "invitation.created", targetTable: "invitations", targetId: invitation.id });
  return invitation;
}

/** Aday satırı önce kilitlenir; davetle ilgili bütün işlemler aynı sırayı izlediği için kilitlenme olmaz. */
async function lockInvitation(tx: Transaction, invitationId: string) {
  const [found] = await tx.select({ applicationId: invitations.applicationId }).from(invitations).where(eq(invitations.id, invitationId));
  if (!found) throw new AppError("NOT_FOUND", "Davet bulunamadı.");
  const [application] = await tx.select().from(applications).where(eq(applications.id, found.applicationId)).for("update");
  const [invitation] = await tx.select().from(invitations).where(eq(invitations.id, invitationId)).for("update");
  return { application, invitation };
}

async function closeInvitation(tx: Transaction, application: Application, invitation: Invitation, status: "declined" | "expired" | "cancelled") {
  await tx.update(invitations).set({ status, holdsSeat: false, respondedAt: status === "declined" ? sql`now()` : null }).where(eq(invitations.id, invitation.id));
  if (invitation.holdsSeat) await releaseSeat(tx, application.eventId, application.category);
}

/** Boşalan yere yedek listenin ilk sıradaki adayını davet eder (05.7). */
export async function inviteNextFromWaitlist(tx: Transaction, eventId: string, category: Application["category"], appUrl: string) {
  const [next] = await tx.select({ application: applications, decision: selectionDecisions }).from(applications)
    .innerJoin(selectionDecisions, and(eq(selectionDecisions.applicationId, applications.id), isNull(selectionDecisions.supersededAt)))
    .where(and(eq(applications.eventId, eventId), eq(applications.category, category), eq(applications.status, "waitlisted")))
    .orderBy(sql`${selectionDecisions.rank} asc nulls last`, asc(applications.createdAt)).limit(1).for("update", { of: applications, skipLocked: true });
  if (!next) return null;
  await tx.update(selectionDecisions).set({ supersededAt: sql`now()` }).where(eq(selectionDecisions.id, next.decision.id));
  await tx.insert(selectionDecisions).values({
    applicationId: next.application.id, outcome: "selected", decidedBy: next.decision.decidedBy, reason: "Yer açıldığı için yedek listeden sırayla alındı.",
  });
  await tx.update(applications).set({ status: "selected" }).where(eq(applications.id, next.application.id));
  return createInvitation(tx, next.application, await getSettings(tx, eventId), null, appUrl);
}

export async function listOwnInvitations(db: Database, actor: Actor) {
  return db.select({
    id: invitations.id, status: invitations.status, expiresAt: invitations.expiresAt, eventName: events.name, slug: events.slug, category: applications.category,
  }).from(invitations).innerJoin(applications, eq(applications.id, invitations.applicationId)).innerJoin(events, eq(events.id, applications.eventId))
    .where(and(sql`lower(${applications.email}) = lower(${actor.email})`, eq(invitations.status, "pending"), sql`${invitations.expiresAt} > now()`))
    .orderBy(asc(invitations.expiresAt));
}

/** Yalnızca davetin sahibi cevap verir. Süre, iş kuyruğunu beklemeden burada da denetlenir (05.5). */
export async function respondToInvitation(db: Database, actor: Actor, invitationId: string, accept: boolean, appUrl: string) {
  await db.transaction(async (tx) => {
    const { application, invitation } = await lockInvitation(tx, invitationId);
    if (application.email.toLowerCase() !== actor.email.toLowerCase()) throw new AppError("NOT_FOUND", "Davet bulunamadı.");
    const { eventId, category } = application;
    await lockEditableEvent(tx, eventId);
    if (invitation.status !== "pending") throw new AppError("CONFLICT", "Bu davet daha önce cevaplandı.");
    if (invitation.expiresAt <= new Date()) throw new AppError("CLOSED", "Davetin süresi doldu.");
    if (!accept) {
      await closeInvitation(tx, application, invitation, "declined");
      await tx.update(applications).set({ status: "withdrawn" }).where(eq(applications.id, application.id));
      await inviteNextFromWaitlist(tx, eventId, category, appUrl);
    } else {
      if (!invitation.holdsSeat) await reserveSeat(tx, eventId, category);
      await tx.update(invitations).set({ status: "accepted", holdsSeat: true, respondedAt: sql`now()` }).where(eq(invitations.id, invitationId));
      await tx.insert(participants).values({ eventId, userId: actor.userId, applicationId: application.id, category });
      await tx.insert(eventRoles).values({ eventId, userId: actor.userId, role: "participant" })
        .onConflictDoUpdate({ target: [eventRoles.userId, eventRoles.eventId, eventRoles.role], set: { revokedAt: null } });
    }
    await writeAudit(tx, { actorId: actor.userId, eventId, action: accept ? "invitation.accepted" : "invitation.declined", targetTable: "invitations", targetId: invitationId });
  });
}

/** Süresi dolan daveti kapatır ve sıradakini çağırır (05.6). İki kez çalışması zararsızdır. */
export async function expireInvitation(db: Database, invitationId: string, appUrl: string) {
  await db.transaction(async (tx) => {
    const { application, invitation } = await lockInvitation(tx, invitationId);
    if (invitation.status !== "pending" || invitation.expiresAt > new Date()) return;
    const [event] = await tx.select().from(events).where(eq(events.id, application.eventId));
    await closeInvitation(tx, application, invitation, "expired");
    await tx.update(applications).set({ status: "withdrawn" }).where(eq(applications.id, application.id));
    await queueTemplateEmail(tx, {
      key: "invitation_expired", eventId: event.id, recipient: application.email, idempotencyKey: `invitation_expired:${invitationId}`,
      variables: { ad: application.fullName, etkinlik: event.name },
    });
    await writeAudit(tx, { eventId: event.id, action: "invitation.expired", targetTable: "invitations", targetId: invitationId });
    if (event.status !== "archived") await inviteNextFromWaitlist(tx, event.id, application.category, appUrl);
  });
}

export async function remindInvitation(db: Database, invitationId: string, appUrl: string) {
  await db.transaction(async (tx) => {
    const { application, invitation } = await lockInvitation(tx, invitationId);
    if (invitation.status !== "pending" || invitation.expiresAt <= new Date()) return;
    const [event] = await tx.select().from(events).where(eq(events.id, application.eventId));
    const [user] = await tx.select().from(users).where(sql`lower(${users.email}) = lower(${application.email})`);
    await queueTemplateEmail(tx, {
      key: "invitation_reminder", eventId: event.id, recipient: application.email, idempotencyKey: `invitation_reminder:${invitationId}`,
      variables: { ad: application.fullName, etkinlik: event.name, son_tarih: formatDateTime(invitation.expiresAt), baglanti: await invitationLink(tx, user, invitation.expiresAt, appUrl) },
    });
  });
}

/** Organizatör cevap bekleyen daveti geri çeker; yer yedekteki kişiye geçer. */
export async function cancelPendingInvitation(tx: Transaction, application: Application) {
  const [pending] = await tx.select().from(invitations).where(and(eq(invitations.applicationId, application.id), inArray(invitations.status, ["pending"]))).for("update");
  if (pending) await closeInvitation(tx, application, pending, "cancelled");
  return Boolean(pending);
}
