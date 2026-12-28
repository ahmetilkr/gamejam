import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { devlogs, participants, teamMembers, teams, teamTasks, users } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { writeAudit } from "../audit/audit-log";
import { can, type Actor } from "../auth/authorization";
import { lockEditableEvent } from "../events/event-guard";
import { claimUpload, releaseFile } from "../files/uploads";
import { canSeeWorkspace, findMembership, findTeam, requireMember } from "./team-access";

export type TaskStatus = (typeof teamTasks.$inferSelect)["status"];

/** Takıma özel çalışma alanı (10.13). */
export async function getWorkspace(db: Database, actor: Actor, eventId: string, teamId: string) {
  const team = await findTeam(db, teamId);
  if (team.eventId !== eventId || !(await canSeeWorkspace(db, actor, team))) throw new AppError("NOT_FOUND", "Takım bulunamadı.");
  const [members, tasks, logs, membership] = await Promise.all([
    db.select({ participantId: participants.id, fullName: users.fullName, category: participants.category }).from(teamMembers).innerJoin(participants, eq(participants.id, teamMembers.participantId))
      .innerJoin(users, eq(users.id, participants.userId)).where(and(eq(teamMembers.teamId, teamId), isNull(teamMembers.leftAt))).orderBy(asc(participants.category), asc(users.fullName)),
    db.select({ id: teamTasks.id, title: teamTasks.title, status: teamTasks.status, assigneeId: teamTasks.assigneeId, assignee: users.fullName }).from(teamTasks)
      .leftJoin(participants, eq(participants.id, teamTasks.assigneeId)).leftJoin(users, eq(users.id, participants.userId)).where(eq(teamTasks.teamId, teamId)).orderBy(asc(teamTasks.createdAt)),
    db.select({ id: devlogs.id, body: devlogs.body, createdAt: devlogs.createdAt, author: users.fullName }).from(devlogs).innerJoin(users, eq(users.id, devlogs.authorId))
      .where(eq(devlogs.teamId, teamId)).orderBy(desc(devlogs.createdAt)).limit(100),
    findMembership(db, actor, team),
  ]);
  return { team, members, tasks, logs, isMember: membership !== null, manages: can(actor, "competition.manage", { eventId }) };
}

/** Takım adı, logosu, profili ve depo adresi; üyeler veya organizatör değiştirir (10.11, 10.12, 11.8). */
export async function updateTeam(
  db: Database, actor: Actor, teamId: string, input: { name: string; profile: string | null; repositoryUrl: string | null; logoToken: string | null; removeLogo: boolean },
) {
  const team = await findTeam(db, teamId);
  const { eventId } = team;
  if (!can(actor, "competition.manage", { eventId })) await requireMember(db, actor, team);
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const taken = await tx.$count(teams, and(eq(teams.eventId, eventId), sql`lower(${teams.name} collate "tr-x-icu") = lower(${input.name} collate "tr-x-icu") and ${teams.id} <> ${teamId}`));
    if (taken) throw new AppError("CONFLICT", "Bu adda bir takım var.");
    const logoFileId = input.logoToken ? (await claimUpload(tx, actor, { token: input.logoToken, purpose: "team_logo", eventId })).id : input.removeLogo ? null : team.logoFileId;
    await tx.update(teams).set({ name: input.name, profile: input.profile, repositoryUrl: input.repositoryUrl, logoFileId }).where(eq(teams.id, teamId));
    if (team.logoFileId && team.logoFileId !== logoFileId) await releaseFile(tx, team.logoFileId);
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "team.updated", targetTable: "teams", targetId: teamId, changes: { name: input.name } });
  });
}

export async function saveTask(db: Database, actor: Actor, teamId: string, input: { taskId: string | null; title: string; assigneeId: string | null; status: TaskStatus }) {
  const team = await findTeam(db, teamId);
  await requireMember(db, actor, team);
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, team.eventId);
    if (input.assigneeId && !(await tx.$count(teamMembers, and(eq(teamMembers.teamId, teamId), eq(teamMembers.participantId, input.assigneeId), isNull(teamMembers.leftAt))))) {
      throw new AppError("INVALID_INPUT", "Görev yalnızca takım üyesine verilir.");
    }
    const { taskId, ...values } = input;
    const saved = taskId
      ? await tx.update(teamTasks).set(values).where(and(eq(teamTasks.id, taskId), eq(teamTasks.teamId, teamId))).returning({ id: teamTasks.id })
      : await tx.insert(teamTasks).values({ teamId, ...values }).returning({ id: teamTasks.id });
    if (!saved.length) throw new AppError("NOT_FOUND", "Görev bulunamadı.");
  });
}
export async function deleteTask(db: Database, actor: Actor, taskId: string) {
  const [task] = await db.select().from(teamTasks).where(eq(teamTasks.id, taskId));
  if (!task) throw new AppError("NOT_FOUND", "Görev bulunamadı.");
  const team = await findTeam(db, task.teamId);
  await requireMember(db, actor, team);
  await db.transaction(async (tx) => { await lockEditableEvent(tx, team.eventId); await tx.delete(teamTasks).where(eq(teamTasks.id, taskId)); });
}

export async function addDevlog(db: Database, actor: Actor, teamId: string, body: string) {
  const team = await findTeam(db, teamId);
  await requireMember(db, actor, team);
  await db.transaction(async (tx) => { await lockEditableEvent(tx, team.eventId); await tx.insert(devlogs).values({ teamId, authorId: actor.userId, body }); });
}

/** Etkinlikteki takımların adı, profili ve üyeleri; etkinlikte rolü olan herkes görür. */
export async function listTeamProfiles(db: Database, actor: Actor, eventId: string) {
  if (!can(actor, "event.view", { eventId })) throw new AppError("FORBIDDEN", "Bu işlem için yetkin yok.");
  const list = await db.select().from(teams).where(eq(teams.eventId, eventId)).orderBy(asc(sql`length(${teams.name})`), asc(teams.name));
  const members = list.length ? await db.select({ teamId: teamMembers.teamId, fullName: users.fullName, category: participants.category }).from(teamMembers)
    .innerJoin(participants, eq(participants.id, teamMembers.participantId)).innerJoin(users, eq(users.id, participants.userId))
    .where(and(inArray(teamMembers.teamId, list.map((t) => t.id)), isNull(teamMembers.leftAt))).orderBy(asc(participants.category), asc(users.fullName)) : [];
  return list.map((t) => ({ id: t.id, name: t.name, profile: t.profile, logoFileId: t.logoFileId, members: members.filter((m) => m.teamId === t.id) }));
}
