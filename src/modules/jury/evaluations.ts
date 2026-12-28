import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { eventResults, eventRoles, eventSettings, games, juryEvaluations, juryScores, participants, teams, users } from "@/db/schema";
import { AppError, FieldErrors } from "@/lib/errors";
import { writeAudit } from "../audit/audit-log";
import { authorize, can, type Actor } from "../auth/authorization";
import { lockEditableEvent } from "../events/event-guard";
import { getTeamDeadline } from "../jam/deadline";
import { enqueueJob } from "../jobs/queue";
import { notifyUsers } from "../notifications/notify";
import { listJuryCriteria } from "./jury-criteria";

const competing = ["submitted", "published"] as const;

/** Teslimi kapanmış, sürümü olan oyunlar. */
export async function listJuryGames(db: Database, eventId: string) {
  const rows = await db.select({ id: games.id, name: games.name, slug: games.slug, teamId: games.teamId, team: teams.name }).from(games).innerJoin(teams, eq(teams.id, games.teamId))
    .where(and(eq(games.eventId, eventId), inArray(games.status, [...competing]))).orderBy(asc(games.name));
  const closed = await Promise.all(rows.map((g) => getTeamDeadline(db, eventId, g.teamId)));
  return rows.filter((_, i) => closed[i]?.hasEnded);
}

/** Etkinliğin katılımcısı, rolü olsa bile puan veremez. */
async function assertIndependent(db: Database, actor: Actor, eventId: string) {
  authorize(actor, "jury.evaluate", { eventId });
  if (await db.$count(participants, and(eq(participants.eventId, eventId), eq(participants.userId, actor.userId)))) throw new AppError("FORBIDDEN", "Etkinliğin katılımcısı jüri olarak puan veremez.");
}

/** Jüri üyesi yalnızca kendi değerlendirmesini görür; diğerlerinin varlığı bile gösterilmez (13.4). */
export async function listOwnEvaluations(db: Database, actor: Actor, eventId: string) {
  await assertIndependent(db, actor, eventId);
  const [list, criteria, own, [settings]] = await Promise.all([
    listJuryGames(db, eventId), listJuryCriteria(db, eventId),
    db.select().from(juryEvaluations).where(and(eq(juryEvaluations.eventId, eventId), eq(juryEvaluations.jurorId, actor.userId))), db.select().from(eventSettings).where(eq(eventSettings.eventId, eventId)),
  ]);
  const scores = own.length ? await db.select().from(juryScores).where(inArray(juryScores.evaluationId, own.map((e) => e.id))) : [];
  return {
    criteria, dueAt: settings?.juryDueAt ?? null,
    games: list.map((game) => {
      const evaluation = own.find((e) => e.gameId === game.id) ?? null;
      return { ...game, evaluation, scores: Object.fromEntries(scores.filter((s) => s.evaluationId === evaluation?.id).map((s) => [s.criterionId, s.score])) };
    }),
  };
}

/** Taslak istenildiği kadar değişir; gönderilen değerlendirme kilitlenir (13.5, 13.8). */
export async function saveEvaluation(db: Database, actor: Actor, gameId: string, input: { scores: Record<string, number>; feedback: string | null; submit: boolean }) {
  const [game] = await db.select().from(games).where(eq(games.id, gameId));
  if (!game || !can(actor, "jury.evaluate", { eventId: game.eventId })) throw new AppError("NOT_FOUND", "Oyun bulunamadı.");
  const { eventId } = game;
  await assertIndependent(db, actor, eventId);
  const criteria = await listJuryCriteria(db, eventId);
  if (!criteria.length) throw new AppError("CLOSED", "Jüri kriterleri henüz belirlenmedi.");
  const errors: Record<string, string> = {};
  for (const c of criteria) {
    const value = input.scores[c.id];
    if (value === undefined) { if (input.submit) errors[`puan_${c.id}`] = "Göndermek için bütün puanları ver."; }
    else if (!Number.isFinite(value) || value < Number(c.minScore) || value > Number(c.maxScore)) errors[`puan_${c.id}`] = `${Number(c.minScore)} ile ${Number(c.maxScore)} arasında olmalı.`;
  }
  if (Object.keys(errors).length) throw new FieldErrors(errors);
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    if (!competing.some((s) => s === game.status) || !(await getTeamDeadline(tx, eventId, game.teamId))?.hasEnded) throw new AppError("CLOSED", "Bu oyunun teslim süresi henüz bitmedi.");
    // Sonuç hesabı ile aynı satır kilitlenir; hesap sürerken puan değişemez.
    await tx.select({ id: eventSettings.id }).from(eventSettings).where(eq(eventSettings.eventId, eventId)).for("update");
    if (await tx.$count(eventResults, eq(eventResults.eventId, eventId))) throw new AppError("CLOSED", "Sonuçlar hesaplandı, puanlama kapandı.");
    const values = { feedback: input.feedback, status: input.submit ? "submitted" as const : "draft" as const, submittedAt: input.submit ? sql`now()` : null };
    const [evaluation] = await tx.insert(juryEvaluations).values({ eventId, gameId, jurorId: actor.userId, ...values })
      .onConflictDoUpdate({ target: [juryEvaluations.gameId, juryEvaluations.jurorId], set: values, setWhere: eq(juryEvaluations.status, "draft") }).returning();
    if (!evaluation) throw new AppError("CONFLICT", "Gönderdiğin değerlendirme değiştirilemez.");
    await tx.delete(juryScores).where(eq(juryScores.evaluationId, evaluation.id));
    const given = criteria.filter((c) => input.scores[c.id] !== undefined);
    if (given.length) await tx.insert(juryScores).values(given.map((c) => ({ eventId, evaluationId: evaluation.id, criterionId: c.id, score: String(input.scores[c.id]) })));
    if (input.submit) await writeAudit(tx, { actorId: actor.userId, eventId, action: "evaluation.submitted", targetTable: "jury_evaluations", targetId: evaluation.id });
  });
}

/** Yanlışlıkla gönderilen değerlendirmeyi organizatör gerekçeyle taslağa çevirir; puanı kendisi değiştiremez. */
export async function reopenEvaluation(db: Database, actor: Actor, evaluationId: string, reason: string) {
  const [found] = await db.select().from(juryEvaluations).where(eq(juryEvaluations.id, evaluationId));
  if (!found || !can(actor, "competition.manage", { eventId: found.eventId })) throw new AppError("NOT_FOUND", "Değerlendirme bulunamadı.");
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, found.eventId);
    await tx.select({ id: eventSettings.id }).from(eventSettings).where(eq(eventSettings.eventId, found.eventId)).for("update");
    if (await tx.$count(eventResults, eq(eventResults.eventId, found.eventId))) throw new AppError("CLOSED", "Sonuçlar hesaplandı. Önce sonuçları geri al.");
    const [row] = await tx.update(juryEvaluations).set({ status: "draft", submittedAt: null }).where(and(eq(juryEvaluations.id, evaluationId), eq(juryEvaluations.status, "submitted"))).returning();
    if (!row) throw new AppError("CONFLICT", "Değerlendirme zaten taslak.");
    await writeAudit(tx, { actorId: actor.userId, eventId: found.eventId, action: "evaluation.reopened", targetTable: "jury_evaluations", targetId: evaluationId, changes: { reason } });
    await notifyUsers(tx, [found.jurorId], { type: "jury", eventId: found.eventId, title: "Bir değerlendirmen yeniden açıldı", body: reason, href: `/etkinlikler/${found.eventId}/degerlendirme` });
  });
}

const activeJurors = (db: Database, eventId: string) => db.select({ id: users.id, fullName: users.fullName }).from(eventRoles).innerJoin(users, eq(users.id, eventRoles.userId))
  .where(and(eq(eventRoles.eventId, eventId), eq(eventRoles.role, "jury"), isNull(eventRoles.revokedAt), eq(users.status, "active"))).orderBy(asc(users.fullName));

/** Eksik değerlendirme takibi (13.7). */
export async function getJuryProgress(db: Database, actor: Actor, eventId: string) {
  authorize(actor, "competition.manage", { eventId });
  const [jurors, list, evaluations] = await Promise.all([activeJurors(db, eventId), listJuryGames(db, eventId), db.select().from(juryEvaluations).where(eq(juryEvaluations.eventId, eventId))]);
  const rows = jurors.map((juror) => ({
    ...juror, evaluations: list.map((game) => ({ game, evaluation: evaluations.find((e) => e.jurorId === juror.id && e.gameId === game.id) ?? null })),
  }));
  return { rows, games: list, missing: rows.reduce((sum, r) => sum + r.evaluations.filter((e) => e.evaluation?.status !== "submitted").length, 0) };
}

/** Son güne bir gün kala, değerlendirmesi eksik jüriye hatırlatma (14.12). */
export async function setJuryDueDate(db: Database, actor: Actor, eventId: string, juryDueAt: Date | null) {
  authorize(actor, "competition.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    await tx.update(eventSettings).set({ juryDueAt }).where(eq(eventSettings.eventId, eventId));
    if (juryDueAt) await enqueueJob(tx, "jury.remind", { eventId }, { runAt: new Date(+juryDueAt - 86_400_000), key: `jury.remind:${eventId}:${+juryDueAt}` });
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "jury.due_date_set", targetTable: "event_settings", changes: { juryDueAt: juryDueAt?.toISOString() ?? null } });
  });
}
export async function remindJury(db: Database, eventId: string, appUrl: string) {
  const [settings] = await db.select().from(eventSettings).where(eq(eventSettings.eventId, eventId));
  if (!settings?.juryDueAt || settings.juryDueAt <= new Date()) return;
  const [jurors, list, done] = await Promise.all([
    activeJurors(db, eventId), listJuryGames(db, eventId), db.select().from(juryEvaluations).where(and(eq(juryEvaluations.eventId, eventId), eq(juryEvaluations.status, "submitted"))),
  ]);
  await db.transaction(async (tx) => {
    for (const juror of jurors) {
      const missing = list.filter((g) => !done.some((e) => e.jurorId === juror.id && e.gameId === g.id)).length;
      if (!missing) continue;
      await notifyUsers(tx, [juror.id], {
        type: "reminder", eventId, title: "Jüri değerlendirmen eksik", body: `${missing} oyunu daha değerlendirmen gerekiyor.`, href: `/etkinlikler/${eventId}/degerlendirme`, key: `jury.remind:${eventId}:${+settings.juryDueAt!}`, emailBaseUrl: appUrl,
      });
    }
  });
}
