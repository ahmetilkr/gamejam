import { eq } from "drizzle-orm";
import { afterAll, describe, expect, test } from "vitest";
import * as s from "@/db/schema";
import { saveJuryCriteria, listJuryCriteria } from "@/modules/jury/jury-criteria";
import { getJuryProgress, listOwnEvaluations, remindJury, reopenEvaluation, saveEvaluation, setJuryDueDate } from "@/modules/jury/evaluations";
import { announceResults, calculateResults, clearResults, getResults, listTeamFeedback, saveAwards, scheduleResults } from "@/modules/jury/results";
import { setGamePublished } from "@/modules/games/games";
import { castVote, getVotingState, setVoteWindow } from "@/modules/voting/votes";
import { signUp } from "@/modules/users/registration";
import { adminActor, APP_URL, hours } from "../setup/application-fixtures";
import { createAccount, lastEmail, roleActor } from "../setup/auth-fixtures";
import { notificationsOf } from "../setup/camp-fixtures";
import { jam, setJam, submittedGame } from "../setup/jam-fixtures";
import { openTestDatabase } from "../setup/test-database";

const { db, close } = openTestDatabase();
afterAll(close);
const criterion = (name: string, weight: number, id: string | null = null) => ({ id, name, minScore: 0, maxScore: 10, weight });

async function contest() {
  const admin = await adminActor(db);
  const c = await jam(db, admin);
  const games = [await submittedGame(db, c.teams[0].actor, c.teams[0].team.id, "Bir"), await submittedGame(db, c.teams[1].actor, c.teams[1].team.id, "İki")];
  await saveJuryCriteria(db, admin, c.event.id, [criterion("Oynanış", 60), criterion("Görsellik", 40)]);
  const criteria = await listJuryCriteria(db, c.event.id);
  const id = (name: string) => criteria.find((x) => x.name === name)!.id;
  const jury = [await roleActor(db, c.event.id, "jury"), await roleActor(db, c.event.id, "jury")];
  await setJam(db, admin, c.event.id, -5, -0.001);
  const score = (juror: number, game: number, a: number, b: number, submit = true) =>
    saveEvaluation(db, jury[juror], games[game].id, { scores: { [id("Oynanış")]: a, [id("Görsellik")]: b }, feedback: "Güzel", submit });
  return { ...c, admin, games, jury, id, score, criteria };
}

describe("jüri", () => {
  test("ağırlıkları 100 etmeyen kriter kaydedilmez; puanlama başlayınca kriter silinmez", async () => {
    const { admin, event, score, criteria } = await contest();
    await expect(saveJuryCriteria(db, admin, event.id, [criterion("A", 60), criterion("B", 30)])).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(saveJuryCriteria(db, admin, event.id, [criterion("A", 0), criterion("B", 100)])).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await score(0, 0, 5, 5, false);
    await expect(saveJuryCriteria(db, admin, event.id, [criterion("Oynanış", 100, criteria.find((c) => c.name === "Oynanış")!.id)])).rejects.toMatchObject({ code: "CONFLICT" });
  });

  test("taslak değişir, gönderilen kilitlenir; kimse başkasının puanını göremez ve değiştiremez", async () => {
    const { admin, event, score, jury, games, id, teams } = await contest();
    await score(0, 0, 3, 3, false);
    await score(0, 0, 8, 7);
    await expect(score(0, 0, 10, 10)).rejects.toMatchObject({ code: "CONFLICT" });
    await score(1, 0, 1, 1); // ikinci jürinin puanı ayrı kayıttır
    const own = await listOwnEvaluations(db, jury[0], event.id);
    expect(own.games.find((g) => g.id === games[0].id)!.scores[id("Oynanış")]).toBe("8.00");
    expect(JSON.stringify(own)).not.toContain(jury[1].userId);
    const input = { scores: {}, feedback: null, submit: false };
    for (const actor of [admin, teams[0].actor, await roleActor(db, event.id, "organizer")]) await expect(saveEvaluation(db, actor, games[0].id, input)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(score(0, 1, 11, 5)).rejects.toMatchObject({ name: "FieldErrors" });
    await expect(saveEvaluation(db, jury[0], games[1].id, { scores: { [id("Oynanış")]: 5 }, feedback: null, submit: true })).rejects.toMatchObject({ name: "FieldErrors" });
    // Organizatör yalnızca yeniden açabilir; puan aynen kalır ve işlem kaydedilir.
    const evaluation = (await getJuryProgress(db, admin, event.id)).rows.find((r) => r.id === jury[0].userId)!.evaluations.find((e) => e.game.id === games[0].id)!.evaluation!;
    await reopenEvaluation(db, admin, evaluation.id, "Yanlış oyuna verilmiş");
    expect((await db.select().from(s.juryScores).where(eq(s.juryScores.evaluationId, evaluation.id))).map((x) => x.score).sort()).toEqual(["7.00", "8.00"]);
    expect(await db.$count(s.auditLogs, eq(s.auditLogs.targetId, evaluation.id))).toBe(2);
  });

  test("teslim bitmeden puan verilmez; katılımcı jüri olsa da puan veremez", async () => {
    const { admin, event, score, teams, games } = await contest();
    await setJam(db, admin, event.id, -5, 5);
    await expect(score(0, 0, 5, 5)).rejects.toMatchObject({ code: "CLOSED" });
    await db.insert(s.eventRoles).values({ eventId: event.id, userId: teams[0].actor.userId, role: "jury" });
    const both = { ...teams[0].actor, roles: [...teams[0].actor.roles, { eventId: event.id, role: "jury" as const }] };
    await expect(saveEvaluation(db, both, games[1].id, { scores: {}, feedback: null, submit: false })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  test("sonuç hesaplanır, planlanan zamana kadar gizli kalır, sonra kilitlenir", async () => {
    const { admin, event, score, games, jury, teams } = await contest();
    await score(0, 0, 10, 5); await score(1, 0, 5, 5); await score(0, 1, 9, 9);
    await expect(calculateResults(db, admin, event.id, { allowMissing: false })).rejects.toThrow("1 değerlendirme eksik");
    await setJuryDueDate(db, admin, event.id, hours(20));
    await remindJury(db, event.id, APP_URL);
    expect([(await notificationsOf(db, jury[0].userId)).length, (await notificationsOf(db, jury[1].userId)).length]).toEqual([0, 1]);
    await score(1, 1, 9, 9);
    expect(await calculateResults(db, admin, event.id, { allowMissing: false })).toEqual([{ gameId: games[1].id, finalScore: 90, rank: 1 }, { gameId: games[0].id, finalScore: 65, rank: 2 }]);
    await expect(score(1, 1, 1, 1)).rejects.toMatchObject({ code: "CLOSED" });
    await saveAwards(db, admin, event.id, [{ category: "En iyi görsel", gameId: games[0].id, rank: 1 }, { category: "En iyi görsel", gameId: games[1].id, rank: 2 }, { category: "Yenilik", gameId: games[0].id, rank: 1 }]);
    await scheduleResults(db, admin, event.id, hours(1));
    for (const actor of [null, jury[0], teams[0].actor]) expect(await getResults(db, actor, event.id)).toBeNull();
    expect(await listTeamFeedback(db, event.id, games[0].id)).toEqual([]);
    await announceResults(db, event.id, APP_URL);
    expect((await notificationsOf(db, teams[0].actor.userId)).filter((n) => n.type === "results")).toHaveLength(0);
    await db.update(s.eventSettings).set({ resultsAnnouncedAt: hours(-0.01) }).where(eq(s.eventSettings.eventId, event.id));
    const shown = (await getResults(db, null, event.id))!;
    expect(shown.ranking.map((r) => r.rank)).toEqual([1, 2]);
    expect(shown.awards).toHaveLength(3);
    expect(await listTeamFeedback(db, event.id, games[0].id)).toEqual(["Güzel", "Güzel"]);
    await expect(clearResults(db, admin, event.id)).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(calculateResults(db, admin, event.id, { allowMissing: true })).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("halk oylaması", () => {
  async function voting() {
    const c = await contest();
    for (const game of c.games) await setGamePublished(db, c.admin, game.id, true);
    await setVoteWindow(db, c.admin, c.event.id, { startsAt: hours(-1), endsAt: hours(1) });
    return c;
  }
  const voter = async () => ({ userId: (await createAccount(db)).user.id });

  test("aynı kişinin eş zamanlı oylarından yalnızca biri sayılır, toplam tutarlı kalır", async () => {
    const { event, games } = await voting();
    const same = await voter();
    const attempts = await Promise.allSettled(Array.from({ length: 8 }, (_, i) => castVote(db, games[i % 2].id, same, null)));
    expect(attempts.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const many = await Promise.all(Array.from({ length: 12 }, voter));
    await Promise.all(many.map((v) => castVote(db, games[0].id, v, null)));
    expect(await db.$count(s.publicVotes, eq(s.publicVotes.eventId, event.id))).toBe(13);
    expect((await getVotingState(db, event.id, same))!.votedGameId).not.toBeNull();
  });

  test("girişsiz, süresi dışında, kendi oyununa ve yayınlanmamış oyuna oy verilmez", async () => {
    const { admin, event, games, teams } = await voting();
    await expect(castVote(db, games[0].id, { anonymousId: "abc" }, null)).rejects.toMatchObject({ code: "LOGIN_REQUIRED" });
    await expect(castVote(db, games[0].id, { userId: teams[0].actor.userId }, null)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await castVote(db, games[1].id, { userId: teams[0].actor.userId }, null);
    await setGamePublished(db, admin, games[0].id, false);
    await expect(castVote(db, games[0].id, await voter(), null)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await setVoteWindow(db, admin, event.id, { startsAt: hours(-2), endsAt: hours(-1) });
    await expect(castVote(db, games[1].id, await voter(), null)).rejects.toMatchObject({ code: "CLOSED" });
  });

  test("art arda oy denemesi sınırlanır", async () => {
    const { games } = await voting();
    const one = await voter();
    const codes: string[] = [];
    for (let i = 0; i < 12; i++) await castVote(db, games[0].id, one, null).then(() => codes.push("ok"), (e) => codes.push(e.code));
    expect(codes[0]).toBe("ok");
    expect(codes.at(-1)).toBe("TOO_MANY_ATTEMPTS");
  });
});

test("izleyici kaydı bağlantı gönderir, var olan hesabı ele vermez", async () => {
  const email = `izleyici-${Date.now()}@example.test`;
  await signUp(db, { fullName: "İzleyici", email }, APP_URL);
  expect((await lastEmail(db, email, "Hesabını etkinleştir")).body).toContain("/sifre-belirle?token=");
  const { user } = await createAccount(db);
  await signUp(db, { fullName: "Başkası", email: user.email }, APP_URL);
  expect(await db.$count(s.emailOutbox, eq(s.emailOutbox.recipient, user.email))).toBe(0);
  expect((await db.select().from(s.users).where(eq(s.users.id, user.id)))[0].fullName).toBe(user.fullName);
});
