import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import type { Database, Transaction } from "@/db/client";
import {
  applications, deadlineExtensions, devlogs, eventSettings, games, participants, supportRequests, teamChanges, teamGenerations, teamMembers, teams, teamTasks, users, type TeamRules,
} from "@/db/schema";
import { AppError } from "@/lib/errors";
import { slugify } from "@/lib/slug";
import { writeAudit } from "../audit/audit-log";
import { authorize, type Actor } from "../auth/authorization";
import { lockEditableEvent } from "../events/event-guard";
import { notifyUsers } from "../notifications/notify";
import { generateTeams, type Candidate } from "./generator";

const activeCandidates = (db: Database | Transaction, eventId: string): Promise<Candidate[]> =>
  db.select({ id: participants.id, category: participants.category, gradeYear: sql<number>`coalesce(${applications.gradeYear}, 0)::int` }).from(participants)
    .leftJoin(applications, eq(applications.id, participants.applicationId)).where(and(eq(participants.eventId, eventId), eq(participants.status, "active"))).orderBy(asc(participants.id));

async function readRules(tx: Transaction, eventId: string): Promise<TeamRules> {
  const [s] = await tx.select().from(eventSettings).where(eq(eventSettings.eventId, eventId));
  return { teamCount: s?.teamCount ?? 0, programmersPerTeam: s?.programmersPerTeam ?? 0, designersPerTeam: s?.designersPerTeam ?? 0 };
}

/** Ön izleme üretir; onaylanana kadar kimse takıma girmez. Yeni ön izleme eskisinin yerini alır (10.6, 10.7). */
export async function previewTeams(db: Database, actor: Actor, eventId: string) {
  authorize(actor, "competition.manage", { eventId });
  return db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const rules = await readRules(tx, eventId);
    const seed = randomBytes(16).toString("hex");
    const result = generateTeams(await activeCandidates(tx, eventId), rules, seed);
    await tx.update(teamGenerations).set({ status: "cancelled" }).where(and(eq(teamGenerations.eventId, eventId), eq(teamGenerations.status, "preview")));
    const [generation] = await tx.insert(teamGenerations).values({ eventId, rules, seed, result, createdBy: actor.userId }).returning();
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "teams.previewed", targetTable: "team_generations", targetId: generation.id, changes: rules });
    return generation;
  });
}

const lockGenerations = (tx: Transaction, eventId: string) => tx.select().from(teamGenerations).where(eq(teamGenerations.eventId, eventId)).orderBy(asc(teamGenerations.id)).for("update");

export async function applyTeams(db: Database, actor: Actor, generationId: string) {
  const [found] = await db.select({ eventId: teamGenerations.eventId }).from(teamGenerations).where(eq(teamGenerations.id, generationId));
  if (!found) throw new AppError("NOT_FOUND", "Ön izleme bulunamadı.");
  const { eventId } = found;
  authorize(actor, "competition.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const all = await lockGenerations(tx, eventId);
    const generation = all.find((g) => g.id === generationId)!;
    if (generation.status !== "preview") throw new AppError("CONFLICT", "Bu ön izleme artık geçerli değil. Yenisini üret.");
    if (await tx.$count(teams, eq(teams.eventId, eventId))) throw new AppError("CONFLICT", "Etkinlikte zaten takımlar var. Önce takımları dağıt.");
    const current = (await activeCandidates(tx, eventId)).map((c) => c.id);
    const drafted = generation.result.flatMap((t) => t.memberIds);
    if (current.length !== drafted.length || current.some((id) => !drafted.includes(id))) throw new AppError("CONFLICT", "Katılımcı listesi ön izlemeden sonra değişti. Yeniden üret.");
    await tx.update(teamGenerations).set({ status: "applied" }).where(eq(teamGenerations.id, generationId));
    for (const draft of generation.result) {
      const [team] = await tx.insert(teams).values({ eventId, generationId, name: draft.name, slug: slugify(draft.name) }).returning();
      await tx.insert(teamMembers).values(draft.memberIds.map((participantId) => ({ eventId, teamId: team.id, participantId })));
      const people = await tx.select({ id: participants.userId }).from(participants).where(inArray(participants.id, draft.memberIds));
      await notifyUsers(tx, people.map((p) => p.id), { type: "team", eventId, title: "Takımın belli oldu", body: `${draft.name} üyesisin. Çalışma alanınız açıldı.`, href: `/etkinlikler/${eventId}/takimlar/${team.id}`, key: `team.assigned:${team.id}` });
    }
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "teams.applied", targetTable: "team_generations", targetId: generationId, changes: { teams: generation.result.length } });
  });
}

/** Takımlar çalışmaya başlamadıysa dağıtılır; üretim kaydı geçmişte kalır (10.9). */
export async function dissolveTeams(db: Database, actor: Actor, eventId: string) {
  authorize(actor, "competition.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    await lockGenerations(tx, eventId);
    const rows = await tx.select({ id: teams.id }).from(teams).where(eq(teams.eventId, eventId)).for("update");
    const ids = rows.map((r) => r.id);
    if (!ids.length) throw new AppError("NOT_FOUND", "Dağıtılacak takım yok.");
    for (const table of [games, teamTasks, devlogs, supportRequests, deadlineExtensions] as const) {
      if (await tx.$count(table, inArray(table.teamId, ids))) throw new AppError("CONFLICT", "Takımlar çalışmaya başlamış, dağıtılamaz. Üyeleri tek tek taşıyabilirsin.");
    }
    await tx.delete(teamChanges).where(inArray(teamChanges.teamId, ids));
    await tx.delete(teamMembers).where(inArray(teamMembers.teamId, ids));
    await tx.delete(teams).where(inArray(teams.id, ids));
    await tx.update(teamGenerations).set({ status: "cancelled" }).where(and(eq(teamGenerations.eventId, eventId), ne(teamGenerations.status, "cancelled")));
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "teams.dissolved", targetTable: "teams", changes: { teams: ids.length } });
  });
}

/** Elle değişiklik; hedef boşsa kişi takımsız kalır (10.8, 10.10). */
export async function moveMember(db: Database, actor: Actor, eventId: string, input: { participantId: string; teamId: string | null; reason: string }) {
  authorize(actor, "competition.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const [person] = await tx.select().from(participants).where(and(eq(participants.id, input.participantId), eq(participants.eventId, eventId), eq(participants.status, "active"))).for("update");
    if (!person) throw new AppError("NOT_FOUND", "Katılımcı bulunamadı.");
    const [current] = await tx.select().from(teamMembers).where(and(eq(teamMembers.participantId, person.id), isNull(teamMembers.leftAt)));
    if ((current?.teamId ?? null) === input.teamId) throw new AppError("CONFLICT", "Kişi zaten bu durumda.");
    if (current) {
      await tx.update(teamMembers).set({ leftAt: sql`now()` }).where(eq(teamMembers.id, current.id));
      await tx.insert(teamChanges).values({ teamId: current.teamId, participantId: person.id, action: input.teamId ? "transferred" : "removed", reason: input.reason, changedBy: actor.userId });
    }
    if (input.teamId) {
      const [team] = await tx.select().from(teams).where(and(eq(teams.id, input.teamId), eq(teams.eventId, eventId)));
      if (!team) throw new AppError("NOT_FOUND", "Takım bulunamadı.");
      await tx.insert(teamMembers).values({ eventId, teamId: team.id, participantId: person.id });
      await tx.insert(teamChanges).values({ teamId: team.id, participantId: person.id, action: "added", reason: input.reason, changedBy: actor.userId });
      await notifyUsers(tx, [person.userId], { type: "team", eventId, title: `Yeni takımın: ${team.name}`, body: input.reason, href: `/etkinlikler/${eventId}/takimlar/${team.id}` });
    }
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "team.member_moved", targetTable: "participants", targetId: person.id, changes: { from: current?.teamId, to: input.teamId, reason: input.reason } });
  });
}

export async function createTeam(db: Database, actor: Actor, eventId: string, name: string) {
  authorize(actor, "competition.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const [team] = await tx.insert(teams).values({ eventId, name, slug: slugify(name) || randomBytes(4).toString("hex") }).onConflictDoNothing().returning();
    if (!team) throw new AppError("CONFLICT", "Bu adda bir takım var.");
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "team.created", targetTable: "teams", targetId: team.id });
  });
}

/** Takım yönetim ekranı. */
export async function getTeamsOverview(db: Database, actor: Actor, eventId: string) {
  authorize(actor, "competition.manage", { eventId });
  const [people, list, generations, changes, [settings]] = await Promise.all([
    db.select({ id: participants.id, fullName: users.fullName, category: participants.category, gradeYear: applications.gradeYear, teamId: teamMembers.teamId }).from(participants)
      .innerJoin(users, eq(users.id, participants.userId)).leftJoin(applications, eq(applications.id, participants.applicationId))
      .leftJoin(teamMembers, and(eq(teamMembers.participantId, participants.id), isNull(teamMembers.leftAt)))
      .where(and(eq(participants.eventId, eventId), eq(participants.status, "active"))).orderBy(asc(participants.category), asc(users.fullName)),
    db.select().from(teams).where(eq(teams.eventId, eventId)).orderBy(asc(sql`length(${teams.name})`), asc(teams.name)),
    db.select({ id: teamGenerations.id, status: teamGenerations.status, rules: teamGenerations.rules, result: teamGenerations.result, createdAt: teamGenerations.createdAt, createdBy: users.fullName })
      .from(teamGenerations).innerJoin(users, eq(users.id, teamGenerations.createdBy)).where(eq(teamGenerations.eventId, eventId)).orderBy(desc(teamGenerations.createdAt)).limit(50),
    db.select({
      id: teamChanges.id, action: teamChanges.action, reason: teamChanges.reason, createdAt: teamChanges.createdAt, team: teams.name, fullName: users.fullName,
      changedBy: sql<string>`(select c.full_name from users c where c.id = ${teamChanges.changedBy})`,
    }).from(teamChanges).innerJoin(teams, eq(teams.id, teamChanges.teamId)).innerJoin(participants, eq(participants.id, teamChanges.participantId)).innerJoin(users, eq(users.id, participants.userId))
      .where(eq(teams.eventId, eventId)).orderBy(desc(teamChanges.createdAt)).limit(100),
    db.select().from(eventSettings).where(eq(eventSettings.eventId, eventId)),
  ]);
  return { people, teams: list, generations, changes, settings, preview: generations.find((g) => g.status === "preview") ?? null };
}
