import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Database, Transaction } from "@/db/client";
import { deadlineExtensions, devlogs, eventPhases, games, gameVersions, jamTopics, supportRequests, teamMembers, participants, teams, teamTasks, users } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { formatDateTime } from "@/lib/labels";
import { writeAudit } from "../audit/audit-log";
import { authorize, can, type Actor } from "../auth/authorization";
import { lockEditableEvent } from "../events/event-guard";
import { enqueueJob } from "../jobs/queue";
import { notifyUsers, usersWithRoles } from "../notifications/notify";
import { getTeamDeadline } from "./deadline";

const HOUR = 3_600_000;

/**
 * Yarışma teması. Zamanı gelmeden organizatör dışında kimseye metin döndürülmez; yalnızca açıklanma zamanı bilinir (26.11).
 */
export async function getJamTopic(db: Database, actor: Actor | null, eventId: string) {
  const [row] = await db.select({ topic: jamTopics.topic, revealAt: jamTopics.revealAt, isRevealed: sql<boolean>`${jamTopics.revealAt} <= now()` }).from(jamTopics).where(eq(jamTopics.eventId, eventId));
  if (!row) return null;
  return { revealAt: row.revealAt, isRevealed: row.isRevealed, topic: row.isRevealed || can(actor, "competition.manage", { eventId }) ? row.topic : null };
}

export async function saveJamTopic(db: Database, actor: Actor, eventId: string, input: { topic: string; revealAt: Date }) {
  authorize(actor, "competition.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const [current] = await tx.select({ isRevealed: sql<boolean>`${jamTopics.revealAt} <= now()` }).from(jamTopics).where(eq(jamTopics.eventId, eventId)).for("update");
    if (current?.isRevealed) throw new AppError("CONFLICT", "Açıklanmış tema değiştirilemez.");
    await tx.insert(jamTopics).values({ eventId, ...input }).onConflictDoUpdate({ target: jamTopics.eventId, set: input });
    await enqueueJob(tx, "topic.reveal", { eventId }, { runAt: input.revealAt, key: `topic.reveal:${eventId}` });
    // Tema metni denetim kaydına yazılmaz; kaydı okuyan biri erken öğrenebilirdi.
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "jam_topic.saved", targetTable: "jam_topics", changes: { revealAt: input.revealAt.toISOString() } });
  });
}

/** Açıklama bildirimi. Erişim kuralı buna bağlı değildir; iş gecikse de tema zamanında görünür. */
export async function announceTopic(db: Database, eventId: string, appUrl: string) {
  await db.transaction(async (tx) => {
    const [topic] = await tx.select().from(jamTopics).where(and(eq(jamTopics.eventId, eventId), sql`${jamTopics.revealAt} <= now()`));
    if (!topic) return;
    await notifyUsers(tx, await usersWithRoles(tx, eventId, ["participant", "instructor", "assistant_instructor", "jury"]), {
      type: "topic", eventId, title: "Yarışma teması açıklandı", body: topic.topic, href: `/etkinlikler/${eventId}/yarisma`, key: `topic.reveal:${eventId}`, emailBaseUrl: appUrl,
    });
  });
}

/** Teslimden bir gün ve iki saat önce, henüz sürüm göndermemiş takımlara hatırlatma (14.11). */
export async function scheduleSubmissionReminders(tx: Transaction, eventId: string, deadline: Date) {
  for (const hours of [24, 2]) {
    await enqueueJob(tx, "submission.remind", { eventId, hours }, { runAt: new Date(+deadline - hours * HOUR), key: `submission.remind:${eventId}:${hours}:${+deadline}` });
  }
}
export async function remindSubmissions(db: Database, eventId: string, hours: number, appUrl: string) {
  await db.transaction(async (tx) => {
    const list = await tx.select({ id: teams.id, name: teams.name }).from(teams)
      .where(and(eq(teams.eventId, eventId), sql`not exists (select 1 from games g join game_versions v on v.game_id = g.id where g.team_id = ${teams.id})`));
    for (const team of list) {
      const state = await getTeamDeadline(tx, eventId, team.id);
      // Süre uzatıldıysa eski zamana göre kurulmuş iş boşa çalışır; yeni süre için ayrıca iş vardır.
      if (!state?.isOpen || +state.deadline - Date.now() > (hours + 1) * HOUR) continue;
      const members = await tx.select({ id: participants.userId }).from(teamMembers).innerJoin(participants, eq(participants.id, teamMembers.participantId)).where(and(eq(teamMembers.teamId, team.id), isNull(teamMembers.leftAt)));
      await notifyUsers(tx, members.map((m) => m.id), {
        type: "reminder", eventId, title: "Oyun teslimi yaklaşıyor", body: `${team.name} henüz oyun göndermedi. Son teslim: ${formatDateTime(state.deadline)}.`,
        href: `/etkinlikler/${eventId}/takimlar/${team.id}`, key: `submission.remind:${team.id}:${hours}:${+state.deadline}`, emailBaseUrl: appUrl,
      });
    }
  });
}

/** Süre yalnızca uzatılır; bütün takımlara veya tek takıma (11.5). */
export async function extendDeadline(db: Database, actor: Actor, eventId: string, input: { teamId: string | null; newDeadline: Date; reason: string }) {
  authorize(actor, "competition.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const [phase] = await tx.select().from(eventPhases).where(and(eq(eventPhases.eventId, eventId), eq(eventPhases.type, "jam"))).for("update");
    if (!phase) throw new AppError("NOT_FOUND", "Önce yarışma tarihlerini gir.");
    const targets = await tx.select({ id: teams.id, name: teams.name, gameStatus: games.status }).from(teams).leftJoin(games, eq(games.teamId, teams.id)).where(and(eq(teams.eventId, eventId), input.teamId ? eq(teams.id, input.teamId) : undefined));
    if (input.teamId && !targets.length) throw new AppError("NOT_FOUND", "Takım bulunamadı.");
    const current = input.teamId ? (await getTeamDeadline(tx, eventId, input.teamId))!.deadline : phase.endsAt;
    if (input.newDeadline <= current || input.newDeadline <= new Date()) throw new AppError("INVALID_INPUT", "Yeni süre, şimdiki teslim zamanından sonra olmalı.");
    if (targets.some((t) => t.gameStatus === "published")) throw new AppError("CONFLICT", "Oyunu yayınlanmış takıma ek süre verilemez. Önce oyunu yayından kaldır.");
    await tx.insert(deadlineExtensions).values({ eventId, ...input, grantedBy: actor.userId });
    await scheduleSubmissionReminders(tx, eventId, input.newDeadline);
    const people = await tx.select({ id: participants.userId }).from(teamMembers).innerJoin(participants, eq(participants.id, teamMembers.participantId))
      .where(and(eq(teamMembers.eventId, eventId), isNull(teamMembers.leftAt), input.teamId ? eq(teamMembers.teamId, input.teamId) : undefined));
    await notifyUsers(tx, people.map((p) => p.id), { type: "deadline", eventId, title: "Teslim süresi uzatıldı", body: `Yeni son teslim: ${formatDateTime(input.newDeadline)}. ${input.reason}`, href: `/etkinlikler/${eventId}/yarisma` });
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "deadline.extended", targetTable: "deadline_extensions", changes: { teamId: input.teamId, newDeadline: input.newDeadline.toISOString(), reason: input.reason } });
  });
}

/** Organizatörün geliştirme ve teslim izleme ekranı (11.11, 11.12). */
export async function getJamProgress(db: Database, actor: Actor, eventId: string) {
  authorize(actor, "competition.manage", { eventId });
  const list = await db.select({ id: teams.id, name: teams.name, repositoryUrl: teams.repositoryUrl, gameId: games.id, gameName: games.name, gameSlug: games.slug, gameStatus: games.status }).from(teams)
    .leftJoin(games, eq(games.teamId, teams.id)).where(eq(teams.eventId, eventId)).orderBy(asc(sql`length(${teams.name})`), asc(teams.name));
  const ids = list.map((t) => t.id);
  if (!ids.length) return { teams: [], extensions: [] };
  const [tasks, logs, versions, support, extensions, deadlines] = await Promise.all([
    db.select({ teamId: teamTasks.teamId, done: sql<number>`count(*) filter (where ${teamTasks.status} = 'done')::int`, total: sql<number>`count(*)::int` }).from(teamTasks).where(inArray(teamTasks.teamId, ids)).groupBy(teamTasks.teamId),
    db.select({ teamId: devlogs.teamId, count: sql<number>`count(*)::int`, last: sql<string>`max(${devlogs.createdAt})` }).from(devlogs).where(inArray(devlogs.teamId, ids)).groupBy(devlogs.teamId),
    db.select({ teamId: games.teamId, count: sql<number>`count(*)::int`, last: sql<string>`max(${gameVersions.submittedAt})` }).from(gameVersions).innerJoin(games, eq(games.id, gameVersions.gameId)).where(inArray(games.teamId, ids)).groupBy(games.teamId),
    db.select({ teamId: supportRequests.teamId, open: sql<number>`count(*)::int` }).from(supportRequests).where(and(inArray(supportRequests.teamId, ids), sql`${supportRequests.status} <> 'resolved'`)).groupBy(supportRequests.teamId),
    db.select({ id: deadlineExtensions.id, team: teams.name, newDeadline: deadlineExtensions.newDeadline, reason: deadlineExtensions.reason, grantedBy: users.fullName }).from(deadlineExtensions)
      .leftJoin(teams, eq(teams.id, deadlineExtensions.teamId)).innerJoin(users, eq(users.id, deadlineExtensions.grantedBy)).where(eq(deadlineExtensions.eventId, eventId)).orderBy(desc(deadlineExtensions.createdAt)),
    Promise.all(ids.map((id) => getTeamDeadline(db, eventId, id))),
  ]);
  const of = <T extends { teamId: string }>(rows: T[], id: string) => rows.find((r) => r.teamId === id);
  return {
    extensions,
    teams: list.map((t, i) => ({
      ...t, deadline: deadlines[i], tasksDone: of(tasks, t.id)?.done ?? 0, tasksTotal: of(tasks, t.id)?.total ?? 0, logCount: of(logs, t.id)?.count ?? 0, lastLog: of(logs, t.id)?.last ?? null,
      versionCount: of(versions, t.id)?.count ?? 0, lastVersion: of(versions, t.id)?.last ?? null, openSupport: of(support, t.id)?.open ?? 0,
    })),
  };
}
