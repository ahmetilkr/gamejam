import { and, asc, eq, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { supportMessages, supportRequests, teams, users } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { can, type Actor } from "../auth/authorization";
import { lockEditableEvent } from "../events/event-guard";
import { notifyUsers, usersWithRoles } from "../notifications/notify";
import { canSeeWorkspace, findMembership, findOwnTeam, findTeam, requireMember } from "../teams/team-access";

export type SupportStatus = (typeof supportRequests.$inferSelect)["status"];

export async function openSupportRequest(db: Database, actor: Actor, teamId: string, input: { subject: string; body: string }) {
  const team = await findTeam(db, teamId);
  await requireMember(db, actor, team);
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, team.eventId);
    const [request] = await tx.insert(supportRequests).values({ teamId, subject: input.subject }).returning();
    await tx.insert(supportMessages).values({ requestId: request.id, authorId: actor.userId, body: input.body });
    await notifyUsers(tx, await usersWithRoles(tx, team.eventId, ["instructor", "assistant_instructor"]), {
      type: "support", eventId: team.eventId, title: `Destek talebi: ${team.name}`, body: input.subject, href: `/etkinlikler/${team.eventId}/destek`, key: `support:${request.id}`,
    });
  });
}

async function loadRequest(db: Database, requestId: string) {
  const [request] = await db.select().from(supportRequests).where(eq(supportRequests.id, requestId));
  if (!request) throw new AppError("NOT_FOUND", "Destek talebi bulunamadı.");
  return { request, team: await findTeam(db, request.teamId) };
}

/** İlk cevap veren eğitmen talebi üstlenir. Karşı tarafa bildirim gider. */
export async function replySupport(db: Database, actor: Actor, requestId: string, body: string) {
  const { team } = await loadRequest(db, requestId);
  const { eventId } = team;
  if (!(await canSeeWorkspace(db, actor, team))) throw new AppError("NOT_FOUND", "Destek talebi bulunamadı.");
  const isStaff = (await findMembership(db, actor, team)) === null;
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const [request] = await tx.select().from(supportRequests).where(eq(supportRequests.id, requestId)).for("update");
    if (request.status === "resolved") throw new AppError("CONFLICT", "Çözülen talebe mesaj eklenemez. Yeni talep aç.");
    const [message] = await tx.insert(supportMessages).values({ requestId, authorId: actor.userId, body }).returning();
    if (isStaff && !request.assigneeId) await tx.update(supportRequests).set({ assigneeId: actor.userId, status: "in_progress" }).where(eq(supportRequests.id, requestId));
    const others = isStaff
      ? (await tx.execute<{ user_id: string }>(sql`select p.user_id from team_members m join participants p on p.id = m.participant_id where m.team_id = ${team.id} and m.left_at is null`)).rows.map((r) => r.user_id)
      : request.assigneeId ? [request.assigneeId] : await usersWithRoles(tx, eventId, ["instructor", "assistant_instructor"]);
    await notifyUsers(tx, others.filter((id) => id !== actor.userId), {
      type: "support", eventId, title: `Destek cevabı: ${request.subject}`, body: body.slice(0, 200), href: isStaff ? `/etkinlikler/${eventId}/takimlar/${team.id}` : `/etkinlikler/${eventId}/destek`, key: `support.message:${message.id}`,
    });
  });
}

export async function resolveSupport(db: Database, actor: Actor, requestId: string) {
  const { team } = await loadRequest(db, requestId);
  if (!(await canSeeWorkspace(db, actor, team))) throw new AppError("NOT_FOUND", "Destek talebi bulunamadı.");
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, team.eventId);
    const done = await tx.update(supportRequests).set({ status: "resolved" }).where(and(eq(supportRequests.id, requestId), sql`${supportRequests.status} <> 'resolved'`)).returning();
    if (!done.length) throw new AppError("CONFLICT", "Talep zaten çözüldü.");
  });
}

/** Eğitmen ve organizatör bütün talepleri, takım üyesi kendi takımınınkileri görür. */
export async function listSupportRequests(db: Database, actor: Actor, eventId: string, teamId?: string) {
  const isStaff = can(actor, "support.answer", { eventId });
  const own = isStaff ? null : await findOwnTeam(db, actor, eventId);
  const scope = isStaff ? teamId : own?.id;
  if (!isStaff && !own) return [];
  const [requests, messages] = await Promise.all([
    db.select({ id: supportRequests.id, subject: supportRequests.subject, status: supportRequests.status, createdAt: supportRequests.createdAt, teamId: teams.id, team: teams.name, assignee: users.fullName }).from(supportRequests)
      .innerJoin(teams, eq(teams.id, supportRequests.teamId)).leftJoin(users, eq(users.id, supportRequests.assigneeId))
      .where(and(eq(teams.eventId, eventId), scope ? eq(teams.id, scope) : undefined)).orderBy(sql`${supportRequests.status} = 'resolved'`, asc(supportRequests.createdAt)),
    db.select({ id: supportMessages.id, requestId: supportMessages.requestId, body: supportMessages.body, createdAt: supportMessages.createdAt, author: users.fullName }).from(supportMessages)
      .innerJoin(supportRequests, eq(supportRequests.id, supportMessages.requestId)).innerJoin(teams, eq(teams.id, supportRequests.teamId)).innerJoin(users, eq(users.id, supportMessages.authorId))
      .where(and(eq(teams.eventId, eventId), scope ? eq(teams.id, scope) : undefined)).orderBy(asc(supportMessages.createdAt)),
  ]);
  return requests.map((r) => ({ ...r, messages: messages.filter((m) => m.requestId === r.id) }));
}
