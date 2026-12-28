import { and, eq, isNull, or, sql } from "drizzle-orm";
import type { Database, Transaction } from "@/db/client";
import { deadlineExtensions, eventPhases, events } from "@/db/schema";
import { AppError } from "@/lib/errors";

/** Takımın teslim zamanı: yarışma bitişi ile genel ve takıma özel uzatmaların en geçi. Karar veritabanı saatiyle verilir. */
export async function getTeamDeadline(db: Database | Transaction, eventId: string, teamId: string) {
  const [phase] = await db.select({
    startsAt: eventPhases.startsAt, endsAt: eventPhases.endsAt, status: events.status, now: sql<string>`now()`,
  }).from(eventPhases).innerJoin(events, eq(events.id, eventPhases.eventId)).where(and(eq(eventPhases.eventId, eventId), eq(eventPhases.type, "jam")));
  if (!phase) return null;
  const extensions = await db.select({ at: deadlineExtensions.newDeadline }).from(deadlineExtensions)
    .where(and(eq(deadlineExtensions.eventId, eventId), or(isNull(deadlineExtensions.teamId), eq(deadlineExtensions.teamId, teamId))));
  const deadline = new Date(Math.max(+phase.endsAt, ...extensions.map((e) => +e.at)));
  const now = new Date(phase.now);
  return { startsAt: phase.startsAt, deadline, isExtended: +deadline > +phase.endsAt, hasStarted: phase.startsAt <= now, isOpen: phase.status === "published" && phase.startsAt <= now && now < deadline, hasEnded: deadline <= now };
}

/** Teslim ve oyun bilgisi değişikliği yalnızca yarışma süresinde yapılır (26.13). */
export async function assertSubmissionOpen(tx: Transaction, eventId: string, teamId: string) {
  const state = await getTeamDeadline(tx, eventId, teamId);
  if (!state) throw new AppError("CLOSED", "Yarışma tarihleri henüz belirlenmedi.");
  if (!state.hasStarted) throw new AppError("CLOSED", "Yarışma henüz başlamadı.");
  if (!state.isOpen) throw new AppError("CLOSED", "Teslim süresi doldu. Değişiklik için organizatörden ek süre iste.");
  return state;
}
