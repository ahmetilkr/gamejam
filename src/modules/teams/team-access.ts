import { and, eq, isNull } from "drizzle-orm";
import type { Database, Transaction } from "@/db/client";
import { participants, teamMembers, teams } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { can, type Actor } from "../auth/authorization";

export async function findTeam(db: Database | Transaction, teamId: string) {
  const [team] = await db.select().from(teams).where(eq(teams.id, teamId));
  if (!team) throw new AppError("NOT_FOUND", "Takım bulunamadı.");
  return team;
}

/** Kişinin takımdaki süren üyeliği. Takımdan veya etkinlikten ayrılan kişi için boştur (26.12). */
export async function findMembership(db: Database | Transaction, actor: Actor, team: { id: string; eventId: string }) {
  if (!can(actor, "event.participate", { eventId: team.eventId })) return null;
  const [row] = await db.select({ participantId: participants.id }).from(teamMembers).innerJoin(participants, eq(participants.id, teamMembers.participantId))
    .where(and(eq(teamMembers.teamId, team.id), isNull(teamMembers.leftAt), eq(participants.userId, actor.userId), eq(participants.status, "active")));
  return row ?? null;
}
export async function requireMember(db: Database | Transaction, actor: Actor, team: { id: string; eventId: string }) {
  const membership = await findMembership(db, actor, team);
  if (!membership) throw new AppError("FORBIDDEN", "Bu işlemi yalnızca takım üyeleri yapabilir.");
  return membership;
}
/** Takımın çalışma alanını üyeleri, organizatörler ve eğitmenler görür. */
export async function canSeeWorkspace(db: Database | Transaction, actor: Actor, team: { id: string; eventId: string }) {
  return can(actor, "competition.manage", { eventId: team.eventId }) || can(actor, "support.answer", { eventId: team.eventId }) || (await findMembership(db, actor, team)) !== null;
}

export async function findOwnTeam(db: Database, actor: Actor, eventId: string) {
  const [row] = await db.select({ team: teams }).from(teams).innerJoin(teamMembers, and(eq(teamMembers.teamId, teams.id), isNull(teamMembers.leftAt)))
    .innerJoin(participants, eq(participants.id, teamMembers.participantId))
    .where(and(eq(teams.eventId, eventId), eq(participants.userId, actor.userId), eq(participants.status, "active")));
  return row?.team ?? null;
}
