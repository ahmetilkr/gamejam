import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { Database, Transaction } from "@/db/client";
import { awardCategories, awards, eventResults, eventSettings, games, juryCriteria, juryEvaluations, juryScores, publicVotes, teams } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { writeAudit } from "../audit/audit-log";
import { authorize, can, type Actor } from "../auth/authorization";
import { lockEditableEvent } from "../events/event-guard";
import { enqueueJob } from "../jobs/queue";
import { notifyUsers, usersWithRoles } from "../notifications/notify";
import { getJuryProgress } from "./evaluations";

type Criterion = { id: string; minScore: string; maxScore: string; weight: string };
type Evaluation = { gameId: string; scores: Record<string, string> };
type TieBreaker = (typeof eventSettings.$inferSelect)["juryTieBreaker"];

const normalize = (c: Criterion, score: string) => (Number(score) - Number(c.minScore)) / (Number(c.maxScore) - Number(c.minScore));
const average = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;

/**
 * Nihai puan (13.9): her jürinin puanı kriter aralığına göre 0-100'e çevrilir, ağırlıkla toplanır ve jürilerin
 * ortalaması alınır. Eşitlikte ayardaki ölçüte bakılır; o da eşitse sıra paylaşılır (13.10).
 */
export function rankGames(gameIds: string[], criteria: Criterion[], evaluations: Evaluation[], votes: Record<string, number>, tieBreaker: TieBreaker) {
  const round = (value: number) => Math.round(value * 1e4) / 1e4;
  const heaviest = [...criteria].sort((a, b) => Number(b.weight) - Number(a.weight));
  const rows = gameIds.flatMap((gameId) => {
    const own = evaluations.filter((e) => e.gameId === gameId);
    if (!own.length) return [];
    const finalScore = round(average(own.map((e) => criteria.reduce((sum, c) => sum + normalize(c, e.scores[c.id]) * Number(c.weight), 0))));
    const tie = tieBreaker === "criterion" ? heaviest.map((c) => round(average(own.map((e) => normalize(c, e.scores[c.id]))))) : tieBreaker === "public_votes" ? [votes[gameId] ?? 0] : [];
    return [{ gameId, finalScore, tie }];
  });
  const compare = (a: (typeof rows)[number], b: (typeof rows)[number]) => b.finalScore - a.finalScore || a.tie.map((v, i) => b.tie[i] - v).find((d) => d !== 0) || 0;
  rows.sort(compare);
  let rank = 0;
  return rows.map((row, i) => {
    if (i === 0 || compare(rows[i - 1], row) !== 0) rank = i + 1;
    return { gameId: row.gameId, finalScore: row.finalScore, rank };
  });
}

const lockSettings = async (tx: Transaction, eventId: string) => {
  const [settings] = await tx.select().from(eventSettings).where(eq(eventSettings.eventId, eventId)).for("update");
  if (!settings) throw new AppError("NOT_FOUND", "Etkinlik ayarları eksik.");
  return settings;
};
const isAnnounced = (settings: { resultsAnnouncedAt: Date | null }) => settings.resultsAnnouncedAt !== null && settings.resultsAnnouncedAt <= new Date();

export async function calculateResults(db: Database, actor: Actor, eventId: string, options: { allowMissing: boolean }) {
  authorize(actor, "competition.manage", { eventId });
  const { missing, games: list } = await getJuryProgress(db, actor, eventId);
  if (!list.length) throw new AppError("CLOSED", "Teslimi kapanmış oyun yok.");
  if (missing && !options.allowMissing) throw new AppError("CONFLICT", `${missing} değerlendirme eksik. Eksikle devam etmek istersen kutuyu işaretle.`);
  return db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const settings = await lockSettings(tx, eventId);
    if (isAnnounced(settings)) throw new AppError("CONFLICT", "Açıklanmış sonuçlar yeniden hesaplanamaz.");
    const criteria = await tx.select().from(juryCriteria).where(eq(juryCriteria.eventId, eventId));
    const submitted = await tx.select().from(juryEvaluations).where(and(eq(juryEvaluations.eventId, eventId), eq(juryEvaluations.status, "submitted")));
    const scores = submitted.length ? await tx.select().from(juryScores).where(inArray(juryScores.evaluationId, submitted.map((e) => e.id))) : [];
    const votes = await tx.select({ gameId: publicVotes.gameId, count: sql<number>`count(*)::int` }).from(publicVotes).where(eq(publicVotes.eventId, eventId)).groupBy(publicVotes.gameId);
    const ranked = rankGames(list.map((g) => g.id), criteria, submitted.map((e) => ({ gameId: e.gameId, scores: Object.fromEntries(scores.filter((s) => s.evaluationId === e.id).map((s) => [s.criterionId, s.score])) })),
      Object.fromEntries(votes.map((v) => [v.gameId, v.count])), settings.juryTieBreaker);
    if (ranked.length < list.length) throw new AppError("CONFLICT", `${list.length - ranked.length} oyunun hiç değerlendirmesi yok.`);
    await tx.delete(eventResults).where(eq(eventResults.eventId, eventId));
    await tx.insert(eventResults).values(ranked.map((r) => ({ eventId, gameId: r.gameId, finalScore: String(r.finalScore), rank: r.rank })));
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "results.calculated", targetTable: "event_results", changes: { games: ranked.length, missingEvaluations: missing, tieBreaker: settings.juryTieBreaker } });
    return ranked;
  });
}

/** Açıklanana kadar sonuç silinip puanlama yeniden açılabilir. */
export async function clearResults(db: Database, actor: Actor, eventId: string) {
  authorize(actor, "competition.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    if (isAnnounced(await lockSettings(tx, eventId))) throw new AppError("CONFLICT", "Açıklanmış sonuçlar geri alınamaz.");
    await tx.delete(eventResults).where(eq(eventResults.eventId, eventId));
    await tx.update(eventSettings).set({ resultsAnnouncedAt: null }).where(eq(eventSettings.eventId, eventId));
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "results.cleared", targetTable: "event_results" });
  });
}

/** Açıklama anını belirler; zaman geldiğinde sonuç kendiliğinden görünür (13.12). */
export async function scheduleResults(db: Database, actor: Actor, eventId: string, at: Date) {
  authorize(actor, "competition.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const settings = await lockSettings(tx, eventId);
    if (isAnnounced(settings)) throw new AppError("CONFLICT", "Sonuçlar zaten açıklandı.");
    if (!(await tx.$count(eventResults, eq(eventResults.eventId, eventId)))) throw new AppError("CONFLICT", "Önce sonuçları hesapla.");
    if (settings.publicVoteEndsAt && at < settings.publicVoteEndsAt) throw new AppError("INVALID_INPUT", "Sonuçlar halk oylaması bitmeden açıklanamaz.");
    await tx.update(eventSettings).set({ resultsAnnouncedAt: at }).where(eq(eventSettings.eventId, eventId));
    await enqueueJob(tx, "results.announce", { eventId }, { runAt: at, key: `results.announce:${eventId}:${+at}` });
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "results.scheduled", targetTable: "event_settings", changes: { at: at.toISOString() } });
  });
}
export async function announceResults(db: Database, eventId: string, appUrl: string) {
  await db.transaction(async (tx) => {
    const [settings] = await tx.select().from(eventSettings).where(eq(eventSettings.eventId, eventId));
    if (!settings || !isAnnounced(settings)) return;
    const { rows: [event] } = await tx.execute<{ slug: string; name: string }>(sql`select slug, name from events where id = ${eventId}`);
    await notifyUsers(tx, await usersWithRoles(tx, eventId, ["participant", "jury", "instructor", "assistant_instructor", "organizer"]), {
      type: "results", eventId, title: "Sonuçlar açıklandı", body: `${event.name} sonuçları yayında.`, href: `/etkinlik/${event.slug}/sonuclar`, key: `results:${eventId}`, emailBaseUrl: appUrl,
    });
    await enqueueJob(tx, "certificates.issue", { eventId }, { key: `certificates.issue:${eventId}:results` });
  });
}

export async function saveAwards(db: Database, actor: Actor, eventId: string, rows: { category: string; gameId: string; rank: number }[]) {
  authorize(actor, "competition.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    if (isAnnounced(await lockSettings(tx, eventId))) throw new AppError("CONFLICT", "Sonuçlar açıklandıktan sonra ödüller değişmez.");
    const known = await tx.select({ id: games.id }).from(games).where(and(eq(games.eventId, eventId), inArray(games.status, ["submitted", "published"])));
    if (rows.some((r) => !known.some((g) => g.id === r.gameId))) throw new AppError("INVALID_INPUT", "Ödül yalnızca bu etkinliğin oyunlarına verilir.");
    const key = (r: (typeof rows)[number]) => `${r.category.toLocaleLowerCase("tr")}:${r.rank}`;
    if (new Set(rows.map(key)).size !== rows.length) throw new AppError("INVALID_INPUT", "Aynı ödülün aynı sırası iki oyuna verilemez.");
    await tx.delete(awards).where(eq(awards.eventId, eventId));
    await tx.delete(awardCategories).where(eq(awardCategories.eventId, eventId));
    const ids = new Map<string, string>();
    for (const row of rows) {
      const name = row.category.toLocaleLowerCase("tr");
      if (!ids.has(name)) ids.set(name, (await tx.insert(awardCategories).values({ eventId, name: row.category }).returning())[0].id);
      await tx.insert(awards).values({ eventId, categoryId: ids.get(name)!, gameId: row.gameId, rank: row.rank });
    }
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "awards.saved", targetTable: "awards", changes: { count: rows.length } });
  });
}

/** Sonuçlar açıklanana kadar yalnızca organizatöre döner. */
export async function getResults(db: Database, actor: Actor | null, eventId: string) {
  const [settings] = await db.select().from(eventSettings).where(eq(eventSettings.eventId, eventId));
  const announced = settings ? isAnnounced(settings) : false;
  if (!announced && !can(actor, "competition.manage", { eventId })) return null;
  // Arşivleme bunu bir transaction içinde çağırır; sorgular sırayla çalışır.
  const ranking = await db.select({ gameId: games.id, name: games.name, slug: games.slug, status: games.status, team: teams.name, finalScore: eventResults.finalScore, rank: eventResults.rank, coverFileId: games.coverFileId }).from(eventResults)
      .innerJoin(games, eq(games.id, eventResults.gameId)).innerJoin(teams, eq(teams.id, games.teamId)).where(eq(eventResults.eventId, eventId)).orderBy(asc(eventResults.rank), asc(games.name));
  const awardRows = await db.select({ category: awardCategories.name, rank: awards.rank, gameId: games.id, name: games.name, slug: games.slug, status: games.status, team: teams.name }).from(awards).innerJoin(awardCategories, eq(awardCategories.id, awards.categoryId))
      .innerJoin(games, eq(games.id, awards.gameId)).innerJoin(teams, eq(teams.id, games.teamId)).where(eq(awards.eventId, eventId)).orderBy(asc(awardCategories.createdAt), asc(awards.rank));
  const votes = await db.select({ gameId: games.id, name: games.name, slug: games.slug, status: games.status, team: teams.name, count: sql<number>`count(${publicVotes.id})::int` }).from(publicVotes).innerJoin(games, eq(games.id, publicVotes.gameId))
      .innerJoin(teams, eq(teams.id, games.teamId)).where(eq(publicVotes.eventId, eventId)).groupBy(games.id, teams.id).orderBy(sql`count(${publicVotes.id}) desc`, asc(games.name));
  const top = votes[0]?.count;
  return { announced, announcedAt: settings?.resultsAnnouncedAt ?? null, settings, ranking, awards: awardRows, votes, favourites: votes.filter((v) => v.count === top) };
}

/** Takım, sonuçlardan sonra jürinin yazılı geri bildirimini jüri adı olmadan okur (13.6). */
export async function listTeamFeedback(db: Database, eventId: string, gameId: string) {
  const [settings] = await db.select().from(eventSettings).where(eq(eventSettings.eventId, eventId));
  if (!settings || !isAnnounced(settings)) return [];
  const rows = await db.select({ feedback: juryEvaluations.feedback }).from(juryEvaluations).where(and(eq(juryEvaluations.gameId, gameId), eq(juryEvaluations.status, "submitted"))).orderBy(asc(juryEvaluations.id));
  return rows.flatMap((r) => r.feedback ?? []);
}
