import { and, asc, eq } from "drizzle-orm";
import type { Database } from "@/db/client";
import { sponsors, sponsorSupports } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { writeAudit } from "../audit/audit-log";
import { authorize, type Actor } from "../auth/authorization";
import { lockEditableEvent } from "../events/event-guard";
import { claimUpload, releaseFile } from "../files/uploads";

type SponsorInput = { name: string; url: string | null; category: string | null; logoToken: string | null };

export async function saveSponsor(db: Database, actor: Actor, eventId: string, sponsorId: string | null, input: SponsorInput) {
  authorize(actor, "event.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const own = and(eq(sponsors.id, sponsorId ?? ""), eq(sponsors.eventId, eventId));
    const [before] = sponsorId ? await tx.select().from(sponsors).where(own).for("update") : [];
    if (sponsorId && !before) throw new AppError("NOT_FOUND", "Sponsor bulunamadı.");
    const { logoToken, ...values } = input;
    const same = (await tx.select().from(sponsors).where(eq(sponsors.eventId, eventId))).find((s) => s.id !== sponsorId && s.name.toLocaleLowerCase("tr") === input.name.toLocaleLowerCase("tr"));
    if (same) throw new AppError("CONFLICT", "Bu adda bir sponsor var.");
    const logoFileId = logoToken ? (await claimUpload(tx, actor, { token: logoToken, purpose: "sponsor_logo", eventId })).id : before?.logoFileId ?? null;
    const [saved] = sponsorId ? await tx.update(sponsors).set({ ...values, logoFileId }).where(own).returning() : await tx.insert(sponsors).values({ eventId, ...values, logoFileId }).returning();
    if (before?.logoFileId && before.logoFileId !== logoFileId) await releaseFile(tx, before.logoFileId);
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "sponsor.saved", targetTable: "sponsors", targetId: saved.id });
  });
}
export async function deleteSponsor(db: Database, actor: Actor, eventId: string, sponsorId: string) {
  authorize(actor, "event.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    if (await tx.$count(sponsorSupports, eq(sponsorSupports.sponsorId, sponsorId))) throw new AppError("CONFLICT", "Destek kaydı olan sponsor silinemez. Önce destekleri sil.");
    const [deleted] = await tx.delete(sponsors).where(and(eq(sponsors.id, sponsorId), eq(sponsors.eventId, eventId))).returning();
    if (!deleted) throw new AppError("NOT_FOUND", "Sponsor bulunamadı.");
    if (deleted.logoFileId) await releaseFile(tx, deleted.logoFileId);
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "sponsor.deleted", targetTable: "sponsors", targetId: sponsorId });
  });
}
export async function addSupport(db: Database, actor: Actor, eventId: string, input: { sponsorId: string; kind: "cash" | "in_kind"; description: string | null; value: string }) {
  authorize(actor, "event.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    if (!(await tx.$count(sponsors, and(eq(sponsors.id, input.sponsorId), eq(sponsors.eventId, eventId))))) throw new AppError("NOT_FOUND", "Sponsor bulunamadı.");
    const [saved] = await tx.insert(sponsorSupports).values(input).returning();
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "sponsor_support.added", targetTable: "sponsor_supports", targetId: saved.id, changes: { kind: input.kind, value: input.value } });
  });
}
export async function deleteSupport(db: Database, actor: Actor, eventId: string, supportId: string) {
  authorize(actor, "event.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const [found] = await tx.select({ value: sponsorSupports.value }).from(sponsorSupports).innerJoin(sponsors, eq(sponsors.id, sponsorSupports.sponsorId)).where(and(eq(sponsorSupports.id, supportId), eq(sponsors.eventId, eventId)));
    if (!found) throw new AppError("NOT_FOUND", "Destek kaydı bulunamadı.");
    await tx.delete(sponsorSupports).where(eq(sponsorSupports.id, supportId));
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "sponsor_support.deleted", targetTable: "sponsor_supports", targetId: supportId, changes: found });
  });
}
export async function listSponsors(db: Database, actor: Actor, eventId: string) {
  authorize(actor, "event.manage", { eventId });
  const [rows, supports] = await Promise.all([
    db.select().from(sponsors).where(eq(sponsors.eventId, eventId)).orderBy(asc(sponsors.category), asc(sponsors.name)),
    db.select({ support: sponsorSupports }).from(sponsorSupports).innerJoin(sponsors, eq(sponsors.id, sponsorSupports.sponsorId)).where(eq(sponsors.eventId, eventId)).orderBy(asc(sponsorSupports.createdAt)),
  ]);
  return rows.map((s) => ({ ...s, supports: supports.flatMap((x) => (x.support.sponsorId === s.id ? [x.support] : [])) }));
}
