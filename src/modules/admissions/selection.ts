import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Database, Transaction } from "@/db/client";
import { applications, eventQuotas, eventSettings, invitations, participants, selectionDecisions } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { writeAudit } from "../audit/audit-log";
import { authorize, type Actor } from "../auth/authorization";
import { rankEligible } from "../applications/evaluation";
import { queueTemplateEmail } from "../email/templates";
import { lockEditableEvent } from "../events/event-guard";
import { cancelPendingInvitation, createInvitation, getSettings, inviteNextFromWaitlist } from "./invitations";

type Category = (typeof applications.$inferSelect)["category"];
type Outcome = (typeof selectionDecisions.$inferSelect)["outcome"];

async function decide(tx: Transaction, applicationId: string, decision: { outcome: Outcome; rank: number | null; isManual: boolean; reason: string | null; decidedBy: string }) {
  await tx.update(selectionDecisions).set({ supersededAt: sql`now()` }).where(and(eq(selectionDecisions.applicationId, applicationId), isNull(selectionDecisions.supersededAt)));
  await tx.insert(selectionDecisions).values({ applicationId, ...decision });
  await tx.update(applications).set({ status: decision.outcome }).where(eq(applications.id, applicationId));
}

/**
 * Puan sırasına göre asil ve yedek listeyi kurar (04.12). Duyurudan önce istendiği kadar yenilenebilir;
 * gerekçeyle elle verilen kararlar korunur ve asil sayısından düşülür.
 */
export async function buildSelectionList(db: Database, actor: Actor, eventId: string, category: Category, waitlistSize: number) {
  authorize(actor, "applications.review", { eventId });
  return db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    // Aynı anda iki liste kurulmasın diye ayar satırı kilitlenir.
    const [settings] = await tx.select().from(eventSettings).where(eq(eventSettings.eventId, eventId)).for("update");
    if (settings?.selectionAnnouncedAt) throw new AppError("CONFLICT", "Sonuçlar duyuruldu. Bundan sonra yalnızca tek tek karar verilebilir.");
    const [quota] = await tx.select().from(eventQuotas).where(and(eq(eventQuotas.eventId, eventId), eq(eventQuotas.category, category)));
    if (!settings || !quota?.capacity) throw new AppError("CONFLICT", "Önce bu kategori için kontenjan gir.");
    const manual = await tx.select({ applicationId: selectionDecisions.applicationId, outcome: selectionDecisions.outcome }).from(selectionDecisions)
      .innerJoin(applications, eq(applications.id, selectionDecisions.applicationId))
      .where(and(eq(applications.eventId, eventId), eq(applications.category, category), eq(selectionDecisions.isManual, true), isNull(selectionDecisions.supersededAt)));
    const candidates = (await rankEligible(tx, eventId, category, settings)).filter((c) => !manual.some((m) => m.applicationId === c.id));
    const seats = Math.max(0, quota.capacity - manual.filter((m) => m.outcome === "selected").length);
    for (const [index, candidate] of candidates.entries()) {
      const outcome: Outcome = index < seats ? "selected" : index < seats + waitlistSize ? "waitlisted" : "rejected";
      const rank = outcome === "selected" ? index + 1 : outcome === "waitlisted" ? index - seats + 1 : null;
      await decide(tx, candidate.id, { outcome, rank, isManual: false, reason: null, decidedBy: actor.userId });
    }
    const counts = { selected: Math.min(seats, candidates.length), waitlisted: Math.max(0, Math.min(waitlistSize, candidates.length - seats)), total: candidates.length };
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "selection.list_built", targetTable: "selection_decisions", changes: { category, ...counts } });
    return counts;
  });
}

/** Gerekçeli elle karar (04.13). Duyurudan sonra "seçildi" kararı hemen davet gönderir. */
export async function decideManually(db: Database, actor: Actor, applicationId: string, input: { outcome: Outcome; reason: string }, appUrl: string) {
  const [found] = await db.select({ eventId: applications.eventId }).from(applications).where(eq(applications.id, applicationId));
  if (!found) throw new AppError("NOT_FOUND", "Başvuru bulunamadı.");
  const { eventId } = found;
  authorize(actor, "applications.review", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const [application] = await tx.select().from(applications).where(eq(applications.id, applicationId)).for("update");
    if (!application.emailVerifiedAt) throw new AppError("CONFLICT", "E-postası doğrulanmamış başvuru için karar verilemez.");
    if (application.status === "withdrawn") throw new AppError("CONFLICT", "Geri çekilen başvuru için karar verilemez.");
    if (await tx.$count(participants, eq(participants.applicationId, applicationId))) throw new AppError("CONFLICT", "Aday katılımını onayladı. Ayrılması katılımcı ekranından yapılır.");
    const settings = await getSettings(tx, eventId);
    const cancelled = input.outcome !== "selected" && (await cancelPendingInvitation(tx, application));
    const rank = input.outcome === "waitlisted" ? await nextWaitlistRank(tx, eventId, application.category) : null;
    await decide(tx, applicationId, { outcome: input.outcome, rank, isManual: true, reason: input.reason, decidedBy: actor.userId });
    if (settings.selectionAnnouncedAt) {
      if (input.outcome === "selected" && !(await tx.$count(invitations, and(eq(invitations.applicationId, applicationId), eq(invitations.status, "pending"))))) {
        await createInvitation(tx, application, settings, actor.userId, appUrl);
      }
      if (cancelled) await inviteNextFromWaitlist(tx, eventId, application.category, appUrl);
    }
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "selection.manual_decision", targetTable: "applications", targetId: applicationId, changes: { outcome: input.outcome, reason: input.reason } });
  });
}

async function nextWaitlistRank(tx: Transaction, eventId: string, category: Category) {
  const [row] = await tx.select({ rank: sql<number>`coalesce(max(${selectionDecisions.rank}), 0)::int + 1` }).from(selectionDecisions)
    .innerJoin(applications, eq(applications.id, selectionDecisions.applicationId))
    .where(and(eq(applications.eventId, eventId), eq(applications.category, category), eq(selectionDecisions.outcome, "waitlisted"), isNull(selectionDecisions.supersededAt)));
  return row.rank;
}

/** Seçilenlere davet, diğerlerine sonuç gönderir. Adaylar sonuçlarını ancak bundan sonra görür. */
export async function announceSelection(db: Database, actor: Actor, eventId: string, appUrl: string) {
  authorize(actor, "applications.review", { eventId });
  return db.transaction(async (tx) => {
    const event = await lockEditableEvent(tx, eventId);
    const [settings] = await tx.select().from(eventSettings).where(eq(eventSettings.eventId, eventId)).for("update");
    if (settings?.selectionAnnouncedAt) throw new AppError("CONFLICT", "Sonuçlar daha önce duyuruldu.");
    const decided = await tx.select({ application: applications, outcome: selectionDecisions.outcome, rank: selectionDecisions.rank }).from(applications)
      .innerJoin(selectionDecisions, and(eq(selectionDecisions.applicationId, applications.id), isNull(selectionDecisions.supersededAt)))
      .where(and(eq(applications.eventId, eventId), inArray(applications.status, ["selected", "waitlisted", "rejected"])))
      .orderBy(sql`${selectionDecisions.rank} asc nulls last`, asc(applications.createdAt));
    if (!decided.some((d) => d.outcome === "selected")) throw new AppError("CONFLICT", "Önce asil listeyi oluştur.");
    await tx.update(eventSettings).set({ selectionAnnouncedAt: sql`now()` }).where(eq(eventSettings.eventId, eventId));
    for (const { application, outcome, rank } of decided) {
      const common = { eventId, recipient: application.email };
      const names = { ad: application.fullName, etkinlik: event.name };
      if (outcome === "selected") await createInvitation(tx, application, settings, actor.userId, appUrl);
      else if (outcome === "waitlisted") await queueTemplateEmail(tx, { key: "waitlisted", ...common, idempotencyKey: `waitlisted:${application.id}`, variables: { ...names, sira: String(rank ?? "-") } });
      else await queueTemplateEmail(tx, { key: "rejected", ...common, idempotencyKey: `rejected:${application.id}`, variables: names });
    }
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "selection.announced", targetTable: "event_settings", changes: { count: decided.length } });
    return decided.filter((d) => d.outcome === "selected").length;
  });
}

/** Kabul ekranı: kontenjan, liste ve davet durumları. */
export async function getSelectionOverview(db: Database, actor: Actor, eventId: string) {
  authorize(actor, "applications.review", { eventId });
  const latestInvitation = sql`(select i.id from invitations i where i.application_id = ${applications.id} order by i.created_at desc limit 1)`;
  const [quotas, [settings], rows] = await Promise.all([
    db.select().from(eventQuotas).where(eq(eventQuotas.eventId, eventId)),
    db.select().from(eventSettings).where(eq(eventSettings.eventId, eventId)),
    db.select({
      id: applications.id, fullName: applications.fullName, category: applications.category, status: applications.status, outcome: selectionDecisions.outcome,
      rank: selectionDecisions.rank, isManual: selectionDecisions.isManual, invitation: { status: invitations.status, expiresAt: invitations.expiresAt },
    }).from(applications).innerJoin(selectionDecisions, and(eq(selectionDecisions.applicationId, applications.id), isNull(selectionDecisions.supersededAt)))
      .leftJoin(invitations, eq(invitations.id, latestInvitation)).where(eq(applications.eventId, eventId))
      .orderBy(asc(applications.category), asc(selectionDecisions.outcome), sql`${selectionDecisions.rank} asc nulls last`, asc(applications.fullName)),
  ]);
  return { quotas, settings, rows };
}
