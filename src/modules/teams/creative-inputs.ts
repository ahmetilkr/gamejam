import { and, asc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { creativeInputs, creativeInputTypes, participants, teamMembers, users } from "@/db/schema";
import { AppError, FieldErrors } from "@/lib/errors";
import { writeAudit } from "../audit/audit-log";
import { authorize, type Actor } from "../auth/authorization";
import { lockEditableEvent } from "../events/event-guard";
import { findOwnParticipant, requireParticipant } from "../trainings/training-access";
import { canSeeWorkspace, findTeam } from "./team-access";

export type InputKind = (typeof creativeInputTypes.$inferSelect)["kind"];
export const INPUT_KINDS: InputKind[] = ["concept", "color", "sentence"];
export const inputName = (typeId: string, position: number) => `girdi_${typeId}_${position}`;

export const listInputTypes = (db: Database, eventId: string) =>
  db.select().from(creativeInputTypes).where(eq(creativeInputTypes.eventId, eventId)).orderBy(asc(creativeInputTypes.kind));

/** Sayısı 0 olan tür istenmez. Girdi verildikten sonra tür kaldırılamaz (09.4). */
export async function saveInputTypes(db: Database, actor: Actor, eventId: string, input: { counts: Record<InputKind, number>; dueAt: Date }) {
  authorize(actor, "competition.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    for (const kind of INPUT_KINDS) {
      const requiredCount = input.counts[kind];
      if (requiredCount > 0) {
        const [type] = await tx.insert(creativeInputTypes).values({ eventId, kind, requiredCount, dueAt: input.dueAt })
          .onConflictDoUpdate({ target: [creativeInputTypes.eventId, creativeInputTypes.kind], set: { requiredCount, dueAt: input.dueAt } }).returning();
        await tx.delete(creativeInputs).where(and(eq(creativeInputs.inputTypeId, type.id), gt(creativeInputs.position, requiredCount)));
        continue;
      }
      const [type] = await tx.select().from(creativeInputTypes).where(and(eq(creativeInputTypes.eventId, eventId), eq(creativeInputTypes.kind, kind)));
      if (!type) continue;
      if (await tx.$count(creativeInputs, eq(creativeInputs.inputTypeId, type.id))) throw new AppError("CONFLICT", "Katılımcıların doldurduğu girdi türü kaldırılamaz.");
      await tx.delete(creativeInputTypes).where(eq(creativeInputTypes.id, type.id));
    }
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "creative_inputs.configured", targetTable: "creative_input_types", changes: { ...input.counts, dueAt: input.dueAt.toISOString() } });
  });
}

/** Kişi yalnızca kendi girdilerini okur. */
export async function getOwnInputs(db: Database, actor: Actor, eventId: string) {
  const participant = await findOwnParticipant(db, actor, eventId);
  if (!participant) return null;
  const [types, values] = await Promise.all([listInputTypes(db, eventId), db.select().from(creativeInputs).where(eq(creativeInputs.participantId, participant.id))]);
  return types.map((type) => ({
    ...type, values: Array.from({ length: type.requiredCount }, (_, i) => values.find((v) => v.inputTypeId === type.id && v.position === i + 1)?.value ?? ""),
  }));
}

const LIMITS: Record<InputKind, number> = { concept: 60, color: 7, sentence: 300 };
/** Boş bırakılan alan eksik sayılır, sonra tamamlanabilir. Süre veritabanı saatiyle denetlenir (09.5). */
export async function saveOwnInputs(db: Database, actor: Actor, eventId: string, answers: Record<string, string>) {
  const participant = await requireParticipant(db, actor, eventId);
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const types = await tx.select({ type: creativeInputTypes, isOpen: sql<boolean>`${creativeInputTypes.dueAt} > now()` }).from(creativeInputTypes).where(eq(creativeInputTypes.eventId, eventId));
    if (!types.length) throw new AppError("NOT_FOUND", "Bu etkinlikte girdi istenmiyor.");
    if (types.some((t) => !t.isOpen)) throw new AppError("CLOSED", "Girdi süresi doldu.");
    const errors: Record<string, string> = {};
    for (const { type } of types) {
      for (let position = 1; position <= type.requiredCount; position++) {
        const name = inputName(type.id, position);
        const value = (answers[name] ?? "").trim();
        const slot = and(eq(creativeInputs.participantId, participant.id), eq(creativeInputs.inputTypeId, type.id), eq(creativeInputs.position, position));
        if (!value) { await tx.delete(creativeInputs).where(slot); continue; }
        if (type.kind === "color" && !/^#[0-9a-f]{6}$/i.test(value)) errors[name] = "Renk seç.";
        else if (value.length > LIMITS[type.kind]) errors[name] = `En fazla ${LIMITS[type.kind]} karakter yaz.`;
        else {
          await tx.insert(creativeInputs).values({ eventId, participantId: participant.id, inputTypeId: type.id, position, value })
            .onConflictDoUpdate({ target: [creativeInputs.participantId, creativeInputs.inputTypeId, creativeInputs.position], set: { value } });
        }
      }
    }
    if (Object.keys(errors).length) throw new FieldErrors(errors);
  });
}

/** Eksik takibi: organizatör yalnızca kaç girdinin eksik olduğunu görür, içeriğini görmez (09.6, 09.7). */
export async function listInputProgress(db: Database, actor: Actor, eventId: string) {
  authorize(actor, "competition.manage", { eventId });
  const types = await listInputTypes(db, eventId);
  const expected = types.reduce((sum, t) => sum + t.requiredCount, 0);
  const rows = await db.select({
    id: participants.id, fullName: users.fullName, given: sql<number>`(select count(*)::int from creative_inputs i where i.participant_id = ${participants.id})`,
  }).from(participants).innerJoin(users, eq(users.id, participants.userId)).where(and(eq(participants.eventId, eventId), eq(participants.status, "active"))).orderBy(asc(users.fullName));
  return { types, expected, rows };
}

/** Takımın girdilerini yalnızca o takımın çalışma alanını görebilenler okur (09.8). */
export async function listTeamInputs(db: Database, actor: Actor, teamId: string) {
  const team = await findTeam(db, teamId);
  if (!(await canSeeWorkspace(db, actor, team))) throw new AppError("FORBIDDEN", "Bu takımın girdilerini göremezsin.");
  const members = db.select({ id: teamMembers.participantId }).from(teamMembers).where(and(eq(teamMembers.teamId, teamId), isNull(teamMembers.leftAt)));
  return db.select({ id: creativeInputs.id, kind: creativeInputTypes.kind, value: creativeInputs.value, fullName: users.fullName }).from(creativeInputs)
    .innerJoin(creativeInputTypes, eq(creativeInputTypes.id, creativeInputs.inputTypeId)).innerJoin(participants, eq(participants.id, creativeInputs.participantId))
    .innerJoin(users, eq(users.id, participants.userId)).where(inArray(creativeInputs.participantId, members)).orderBy(asc(creativeInputTypes.kind), asc(users.fullName), asc(creativeInputs.position));
}
