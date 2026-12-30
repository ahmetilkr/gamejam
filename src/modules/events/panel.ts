import { and, asc, count, eq, gt, inArray, isNotNull, isNull, lt, notExists, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { applicationReviews, applications, attendanceRecords, events, mediaPosts, participants, supportRequests, teamMembers, teams, trainings, trainingSessions, trainingStaff } from "@/db/schema";
import { formatDateTime } from "@/lib/labels";
import { can, type Actor } from "@/modules/auth/authorization";
import { getTeamDeadline } from "@/modules/jam/deadline";
import { listOwnEvaluations } from "@/modules/jury/evaluations";

export type PanelTask = { eventId: string; text: string; href: string; action: string; /** Menüde sayfanın yanında yazan sayı. */ count?: number };

/** Panelde kişinin rolüne göre bekleyen işler (25.3). Yalnızca yayındaki etkinlikler; yalnızca yetkisi olan sayfalara gider. */
export async function listPanelTasks(db: Database, actor: Actor, eventIds: string[]): Promise<PanelTask[]> {
  if (!eventIds.length) return [];
  const live = (await db.select({ id: events.id }).from(events).where(and(inArray(events.id, eventIds), eq(events.status, "published")))).map((e) => e.id);
  const within = (permission: "applications.review" | "event.manage" | "support.answer" | "training.teach" | "jury.evaluate" | "event.participate") => live.filter((eventId) => can(actor, permission, { eventId }));
  const [reviewed, managed, supported, taught, judged, joined] = [within("applications.review"), within("event.manage"), within("support.answer"), within("training.teach"), within("jury.evaluate"), within("event.participate")];

  const [unreviewed, posts, requests, teaching, unmarked, ownTeams, attending] = await Promise.all([
    reviewed.length ? db.select({ eventId: applications.eventId, n: count() }).from(applications).where(and(
      inArray(applications.eventId, reviewed), isNotNull(applications.emailVerifiedAt), inArray(applications.status, ["submitted", "under_review"]),
      notExists(db.select({ id: applicationReviews.id }).from(applicationReviews).where(eq(applicationReviews.applicationId, applications.id))),
    )).groupBy(applications.eventId) : [],
    managed.length ? db.select({ eventId: mediaPosts.eventId, n: count() }).from(mediaPosts).where(and(inArray(mediaPosts.eventId, managed), eq(mediaPosts.moderationStatus, "pending"))).groupBy(mediaPosts.eventId) : [],
    supported.length ? db.select({ eventId: teams.eventId, n: count() }).from(supportRequests).innerJoin(teams, eq(teams.id, supportRequests.teamId))
      .where(and(inArray(teams.eventId, supported), eq(supportRequests.status, "open"))).groupBy(teams.eventId) : [],
    taught.length ? db.select({ eventId: trainingSessions.eventId, id: trainingSessions.id, title: trainings.title, startsAt: trainingSessions.startsAt }).from(trainingSessions)
      .innerJoin(trainings, eq(trainings.id, trainingSessions.trainingId)).innerJoin(trainingStaff, and(eq(trainingStaff.trainingId, trainings.id), eq(trainingStaff.userId, actor.userId)))
      .where(and(inArray(trainingSessions.eventId, taught), isNull(trainingSessions.cancelledAt), gt(trainingSessions.startsAt, sql`now()`))).orderBy(asc(trainingSessions.startsAt)).limit(1) : [],
    taught.length ? db.select({ eventId: trainingSessions.eventId, id: trainingSessions.id, title: trainings.title, startsAt: trainingSessions.startsAt }).from(trainingSessions)
      .innerJoin(trainings, eq(trainings.id, trainingSessions.trainingId)).innerJoin(trainingStaff, and(eq(trainingStaff.trainingId, trainings.id), eq(trainingStaff.userId, actor.userId)))
      .where(and(
        inArray(trainingSessions.eventId, taught), isNull(trainingSessions.cancelledAt), lt(trainingSessions.startsAt, sql`now()`),
        notExists(db.select({ id: attendanceRecords.id }).from(attendanceRecords).where(eq(attendanceRecords.sessionId, trainingSessions.id))),
      )).orderBy(asc(trainingSessions.startsAt)).limit(5) : [],
    joined.length ? db.select({ eventId: teams.eventId, id: teams.id, name: teams.name }).from(teamMembers).innerJoin(teams, eq(teams.id, teamMembers.teamId)).innerJoin(participants, eq(participants.id, teamMembers.participantId))
      .where(and(inArray(teams.eventId, joined), eq(participants.userId, actor.userId), isNull(teamMembers.leftAt))) : [],
    joined.length ? db.select({ eventId: trainingSessions.eventId, title: trainings.title, startsAt: trainingSessions.startsAt, location: trainingSessions.location }).from(trainingSessions).innerJoin(trainings, eq(trainings.id, trainingSessions.trainingId))
      .innerJoin(participants, and(eq(participants.eventId, trainingSessions.eventId), eq(participants.userId, actor.userId), eq(participants.status, "active")))
      .where(and(inArray(trainingSessions.eventId, joined), isNull(trainingSessions.cancelledAt), gt(trainingSessions.startsAt, sql`now()`))).orderBy(asc(trainingSessions.startsAt)).limit(1) : [],
  ]);

  const tasks: PanelTask[] = [];
  const add = (eventId: string, text: string, page: string, action: string, count?: number) => tasks.push({ eventId, text, href: `/etkinlikler/${eventId}/${page}`, action, count });
  for (const r of unmarked) add(r.eventId, `${r.title}, ${formatDateTime(r.startsAt)}: yoklama alınmadı`, `oturumlar/${r.id}`, "Yoklama al");
  for (const r of teaching) add(r.eventId, `Sıradaki dersin ${r.title}, ${formatDateTime(r.startsAt)}`, `oturumlar/${r.id}`, "Oturumu aç");
  const [evaluations, deadlines] = await Promise.all([Promise.all(judged.map((id) => listOwnEvaluations(db, actor, id))), Promise.all(ownTeams.map((t) => getTeamDeadline(db, t.eventId, t.id)))]);
  judged.forEach((id, i) => {
    const left = evaluations[i].games.filter((g) => g.evaluation?.status !== "submitted").length;
    if (left) add(id, `${left} oyun puanını bekliyor`, "degerlendirme", "Puan ver", left);
  });
  ownTeams.forEach((t, i) => (deadlines[i]?.isOpen
    ? add(t.eventId, `${t.name}: oyunu ${formatDateTime(deadlines[i]!.deadline)} tarihine kadar teslim edin`, `takimlar/${t.id}/oyun`, "Oyun sayfası")
    : add(t.eventId, `Takımın: ${t.name}`, `takimlar/${t.id}`, "Takımı aç")));
  for (const r of attending) add(r.eventId, `Sıradaki eğitim ${r.title}, ${formatDateTime(r.startsAt)}${r.location ? `, ${r.location}` : ""}`, "program", "Programı aç");
  for (const r of unreviewed) add(r.eventId, `${r.n} başvuru değerlendirilmedi`, "basvurular", "Başvurulara bak", r.n);
  for (const r of requests) add(r.eventId, `${r.n} destek isteği cevap bekliyor`, "destek", "Cevapla", r.n);
  for (const r of posts) add(r.eventId, `${r.n} paylaşım onay bekliyor`, "medya/denetim", "Paylaşımlara bak", r.n);
  return tasks;
}
