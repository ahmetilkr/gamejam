import { and, eq, isNull, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { applications, eventRoles, invitations, participants, teamChanges, teamMembers } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { inviteNextFromWaitlist } from "../admissions/invitations";
import { releaseSeat } from "../admissions/seats";
import { writeAudit } from "../audit/audit-log";
import { can, type Actor } from "../auth/authorization";
import { lockEditableEvent } from "../events/event-guard";

/**
 * Katılımcı ayrılır: takım üyeliği ve etkinlik rolü aynı işlemde kapanır, yetkileri sonraki istekte biter (26.12).
 * Takımlar kurulmadıysa boşalan yere yedekten çağrılır; kurulduysa takım elle düzenlenir (10.10).
 */
export async function withdrawParticipant(db: Database, actor: Actor, participantId: string, reason: string, appUrl: string) {
  const [found] = await db.select().from(participants).where(eq(participants.id, participantId));
  if (!found || !(can(actor, "competition.manage", { eventId: found.eventId }) || (found.userId === actor.userId && can(actor, "event.participate", { eventId: found.eventId })))) {
    throw new AppError("NOT_FOUND", "Katılımcı bulunamadı.");
  }
  const { eventId, category, userId, applicationId } = found;
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const [left] = await tx.update(participants).set({ status: "withdrawn", leftAt: sql`now()` }).where(and(eq(participants.id, participantId), eq(participants.status, "active"))).returning();
    if (!left) throw new AppError("CONFLICT", "Katılımcı zaten ayrılmış.");
    const [membership] = await tx.update(teamMembers).set({ leftAt: sql`now()` }).where(and(eq(teamMembers.participantId, participantId), isNull(teamMembers.leftAt))).returning();
    if (membership) await tx.insert(teamChanges).values({ teamId: membership.teamId, participantId, action: "left", reason, changedBy: actor.userId });
    await tx.update(eventRoles).set({ revokedAt: sql`now()` }).where(and(eq(eventRoles.eventId, eventId), eq(eventRoles.userId, userId), eq(eventRoles.role, "participant"), isNull(eventRoles.revokedAt)));
    if (applicationId) {
      await tx.update(applications).set({ status: "withdrawn" }).where(eq(applications.id, applicationId));
      const [invitation] = await tx.select().from(invitations).where(and(eq(invitations.applicationId, applicationId), eq(invitations.holdsSeat, true))).for("update");
      if (invitation) {
        await tx.update(invitations).set({ holdsSeat: false }).where(eq(invitations.id, invitation.id));
        await releaseSeat(tx, eventId, category);
        if (!membership) await inviteNextFromWaitlist(tx, eventId, category, appUrl);
      }
    }
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "participant.withdrawn", targetTable: "participants", targetId: participantId, changes: { reason } });
  });
}
