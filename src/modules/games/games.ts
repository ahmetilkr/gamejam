import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import type { Database, Transaction } from "@/db/client";
import { events, files, gameCredits, gameMedia, games, gameVersions, participants, teamMembers, teams, users } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { slugify } from "@/lib/slug";
import { writeAudit } from "../audit/audit-log";
import { authorize, can, type Actor } from "../auth/authorization";
import { lockEditableEvent } from "../events/event-guard";
import { claimUpload, releaseFile } from "../files/uploads";
import { assertSubmissionOpen, getTeamDeadline } from "../jam/deadline";
import { notifyUsers } from "../notifications/notify";
import { canSeeWorkspace, findTeam, requireMember } from "../teams/team-access";

export type GameRow = typeof games.$inferSelect;
export type GameDetails = Pick<GameRow, "name" | "description" | "genre" | "engine" | "technologies" | "videoUrl" | "repositoryUrl" | "howToPlay">;
export const MAX_SCREENSHOTS = 8;

/** Yazma işlemlerinin ortak girişi: üyelik, arşiv ve süre aynı transaction'da denetlenir. */
async function openTeamGame<T>(db: Database, actor: Actor, teamId: string, work: (tx: Transaction, team: typeof teams.$inferSelect, game: GameRow | undefined) => Promise<T>) {
  const team = await findTeam(db, teamId);
  await requireMember(db, actor, team);
  return db.transaction(async (tx) => {
    await lockEditableEvent(tx, team.eventId);
    // Takım satırı kilitlenir: iki üye aynı anda ilk kaydı oluşturamaz, sürüm numaraları çakışmaz.
    await tx.select({ id: teams.id }).from(teams).where(eq(teams.id, teamId)).for("update");
    await requireMember(tx, actor, team);
    await assertSubmissionOpen(tx, team.eventId, teamId);
    const [game] = await tx.select().from(games).where(eq(games.teamId, teamId));
    if (game?.status === "published") throw new AppError("CONFLICT", "Yayınlanan oyun değiştirilemez.");
    return work(tx, team, game);
  });
}
const requireGame = (game: GameRow | undefined) => { if (!game) throw new AppError("NOT_FOUND", "Önce oyun bilgilerini kaydet."); return game; };

export async function saveGameDetails(db: Database, actor: Actor, teamId: string, input: GameDetails & { coverToken: string | null; credits: { participantId: string; contribution: string }[] }) {
  return openTeamGame(db, actor, teamId, async (tx, team, existing) => {
    const { coverToken, credits, ...details } = input;
    const coverFileId = coverToken ? (await claimUpload(tx, actor, { token: coverToken, purpose: "game_image", eventId: team.eventId })).id : existing?.coverFileId ?? null;
    let game = existing;
    if (game) {
      await tx.update(games).set({ ...details, coverFileId }).where(eq(games.id, game.id));
      if (game.coverFileId && game.coverFileId !== coverFileId) await releaseFile(tx, game.coverFileId);
    } else {
      // Adres kalıcıdır: ad sonradan değişse de aynı kalır (12.15).
      const slug = `${slugify(details.name).slice(0, 60) || "oyun"}-${randomBytes(3).toString("hex")}`;
      [game] = await tx.insert(games).values({ eventId: team.eventId, teamId, slug, ...details, coverFileId }).returning();
    }
    const members = await tx.select({ id: teamMembers.participantId }).from(teamMembers).where(eq(teamMembers.teamId, teamId));
    if (credits.some((c) => !members.some((m) => m.id === c.participantId))) throw new AppError("INVALID_INPUT", "Görev yalnızca takım üyesine yazılır.");
    await tx.delete(gameCredits).where(eq(gameCredits.gameId, game.id));
    if (credits.length) await tx.insert(gameCredits).values(credits.map((c) => ({ gameId: game.id, ...c })));
    await writeAudit(tx, { actorId: actor.userId, eventId: team.eventId, action: "game.saved", targetTable: "games", targetId: game.id });
    return game.id;
  });
}

export const addScreenshot = (db: Database, actor: Actor, teamId: string, input: { token: string; caption: string | null }) =>
  openTeamGame(db, actor, teamId, async (tx, team, existing) => {
    const game = requireGame(existing);
    const count = await tx.$count(gameMedia, eq(gameMedia.gameId, game.id));
    if (count >= MAX_SCREENSHOTS) throw new AppError("CONFLICT", `En fazla ${MAX_SCREENSHOTS} ekran görüntüsü eklenir.`);
    const file = await claimUpload(tx, actor, { token: input.token, purpose: "game_image", eventId: team.eventId });
    await tx.insert(gameMedia).values({ gameId: game.id, fileId: file.id, caption: input.caption, position: count });
  });
export const removeScreenshot = (db: Database, actor: Actor, teamId: string, mediaId: string) =>
  openTeamGame(db, actor, teamId, async (tx, _team, existing) => {
    const [media] = await tx.delete(gameMedia).where(and(eq(gameMedia.id, mediaId), eq(gameMedia.gameId, requireGame(existing).id))).returning();
    if (!media) throw new AppError("NOT_FOUND", "Görsel bulunamadı.");
    await releaseFile(tx, media.fileId);
  });

/** Yeni sürüm. Son gönderilen kendiliğinden jüri sürümü olur; takım süre bitene kadar başkasını seçebilir (12.9, 12.12). */
export async function submitVersion(db: Database, actor: Actor, teamId: string, input: { fileToken: string | null; url: string | null; isHtml5: boolean; note: string | null }, findRoot: (storageKey: string) => Promise<string>) {
  if (Boolean(input.fileToken) === Boolean(input.url)) throw new AppError("INVALID_INPUT", "Oyun dosyası veya indirme bağlantısından yalnızca birini ver.");
  if (input.isHtml5 && !input.fileToken) throw new AppError("INVALID_INPUT", "Tarayıcıda oynanacak oyun için ZIP dosyası yükle.");
  return openTeamGame(db, actor, teamId, async (tx, team, existing) => {
    const game = requireGame(existing);
    const file = input.fileToken ? await claimUpload(tx, actor, { token: input.fileToken, purpose: "game_build", eventId: team.eventId }) : null;
    const html5Root = input.isHtml5 && file ? await findRoot(file.storageKey) : null;
    const [{ last }] = await tx.select({ last: sql<number>`coalesce(max(${gameVersions.versionNo}), 0)::int` }).from(gameVersions).where(eq(gameVersions.gameId, game.id));
    await tx.update(gameVersions).set({ isFinal: false }).where(eq(gameVersions.gameId, game.id));
    const [version] = await tx.insert(gameVersions).values({
      gameId: game.id, versionNo: last + 1, fileId: file?.id, url: input.url, submittedBy: actor.userId, isHtml5: input.isHtml5, html5Root, note: input.note, isFinal: true,
    }).returning();
    if (game.status === "draft") await tx.update(games).set({ status: "submitted" }).where(eq(games.id, game.id));
    await writeAudit(tx, { actorId: actor.userId, eventId: team.eventId, action: "game.version_submitted", targetTable: "game_versions", targetId: version.id, changes: { versionNo: version.versionNo, sha256: file?.sha256 ?? null } });
    return version;
  });
}

export const chooseFinalVersion = (db: Database, actor: Actor, teamId: string, versionId: string) =>
  openTeamGame(db, actor, teamId, async (tx, team, existing) => {
    const game = requireGame(existing);
    await tx.update(gameVersions).set({ isFinal: false }).where(eq(gameVersions.gameId, game.id));
    const [chosen] = await tx.update(gameVersions).set({ isFinal: true }).where(and(eq(gameVersions.id, versionId), eq(gameVersions.gameId, game.id))).returning();
    if (!chosen) throw new AppError("NOT_FOUND", "Sürüm bulunamadı.");
    await writeAudit(tx, { actorId: actor.userId, eventId: team.eventId, action: "game.final_chosen", targetTable: "game_versions", targetId: versionId, changes: { versionNo: chosen.versionNo } });
  });

/** Yayın yalnızca teslim süresi bittikten sonra ve organizatör onayıyla (12.14). */
export async function setGamePublished(db: Database, actor: Actor, gameId: string, publish: boolean) {
  const [found] = await db.select().from(games).where(eq(games.id, gameId));
  if (!found) throw new AppError("NOT_FOUND", "Oyun bulunamadı.");
  const { eventId, teamId } = found;
  authorize(actor, "competition.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const [game] = await tx.select().from(games).where(eq(games.id, gameId)).for("update");
    if ((game.status === "published") === publish) throw new AppError("CONFLICT", "Oyunun durumu değişmiş. Sayfayı yenile.");
    if (publish) {
      if (game.status === "draft") throw new AppError("CONFLICT", "Sürümü olmayan oyun yayınlanamaz.");
      if (!(await getTeamDeadline(tx, eventId, teamId))?.hasEnded) throw new AppError("CLOSED", "Teslim süresi bitmeden oyun yayınlanamaz.");
    }
    await tx.update(games).set(publish ? { status: "published", publishedBy: actor.userId } : { status: "unpublished" }).where(eq(games.id, gameId));
    await writeAudit(tx, { actorId: actor.userId, eventId, action: publish ? "game.published" : "game.unpublished", targetTable: "games", targetId: gameId });
    if (publish) {
      const people = await tx.select({ id: participants.userId }).from(teamMembers).innerJoin(participants, eq(participants.id, teamMembers.participantId)).where(and(eq(teamMembers.teamId, teamId), isNull(teamMembers.leftAt)));
      await notifyUsers(tx, people.map((p) => p.id), { type: "game", eventId, title: `${game.name} yayınlandı`, body: "Oyun sayfanız artık herkese açık.", href: `/oyun/${game.slug}` });
    }
  });
}

/** Yayınlanmamış oyunu takım, organizatör, eğitmen ve teslimden sonra jüri görür. */
export async function canSeeGame(db: Database, actor: Actor | null, game: GameRow) {
  if (game.status === "published") return true;
  if (!actor) return false;
  const team = { id: game.teamId, eventId: game.eventId };
  if (await canSeeWorkspace(db, actor, team)) return true;
  return can(actor, "jury.evaluate", { eventId: game.eventId }) && Boolean((await getTeamDeadline(db, game.eventId, game.teamId))?.hasEnded);
}

async function loadGame(db: Database, game: GameRow) {
  const [media, credits, versions, [team], [event]] = await Promise.all([
    db.select({ id: gameMedia.id, fileId: gameMedia.fileId, caption: gameMedia.caption }).from(gameMedia).where(eq(gameMedia.gameId, game.id)).orderBy(asc(gameMedia.position), asc(gameMedia.createdAt)),
    db.select({ participantId: gameCredits.participantId, contribution: gameCredits.contribution, fullName: users.fullName }).from(gameCredits)
      .innerJoin(participants, eq(participants.id, gameCredits.participantId)).innerJoin(users, eq(users.id, participants.userId)).where(eq(gameCredits.gameId, game.id)).orderBy(asc(users.fullName)),
    db.select({ version: gameVersions, fileName: files.originalName, sizeBytes: files.sizeBytes, submitter: users.fullName }).from(gameVersions).leftJoin(files, eq(files.id, gameVersions.fileId))
      .innerJoin(users, eq(users.id, gameVersions.submittedBy)).where(eq(gameVersions.gameId, game.id)).orderBy(desc(gameVersions.versionNo)),
    db.select().from(teams).where(eq(teams.id, game.teamId)),
    db.select().from(events).where(eq(events.id, game.eventId)),
  ]);
  return { game, media, credits, versions, team, event, final: versions.find((v) => v.version.isFinal) ?? null };
}

export async function getTeamGame(db: Database, actor: Actor, teamId: string) {
  const team = await findTeam(db, teamId);
  if (!(await canSeeWorkspace(db, actor, team))) throw new AppError("NOT_FOUND", "Takım bulunamadı.");
  const [game] = await db.select().from(games).where(eq(games.teamId, teamId));
  return game ? loadGame(db, game) : null;
}

/** Kalıcı oyun sayfası. */
export async function getGamePage(db: Database, actor: Actor | null, slug: string) {
  const [game] = await db.select().from(games).where(eq(games.slug, slug));
  if (!game || !(await canSeeGame(db, actor, game))) return null;
  return loadGame(db, game);
}

export async function listPublishedGames(db: Database, eventId: string) {
  return db.select({ id: games.id, name: games.name, slug: games.slug, genre: games.genre, coverFileId: games.coverFileId, team: teams.name,
    isPlayable: sql<boolean>`exists (select 1 from game_versions v where v.game_id = ${games.id} and v.is_final and v.is_html5)` })
    .from(games).innerJoin(teams, eq(teams.id, games.teamId)).where(and(eq(games.eventId, eventId), eq(games.status, "published"))).orderBy(asc(games.name));
}

/** Oyuna bağlı görsel veya sürüm dosyasını okuyabilir mi. */
export async function canReadGameFile(db: Database, actor: Actor | null, fileId: string) {
  const [row] = await db.selectDistinct({ game: games }).from(games).leftJoin(gameMedia, eq(gameMedia.gameId, games.id)).leftJoin(gameVersions, eq(gameVersions.gameId, games.id))
    .where(sql`${games.coverFileId} = ${fileId} or ${gameMedia.fileId} = ${fileId} or ${gameVersions.fileId} = ${fileId}`).limit(1);
  if (!row || !(await canSeeGame(db, actor, row.game))) return false;
  const [version] = await db.select({ isFinal: gameVersions.isFinal }).from(gameVersions).where(eq(gameVersions.fileId, fileId));
  // Herkese ve jüriye yalnızca kesinleşen sürüm açıktır; eski sürümler takımın çalışma alanında kalır.
  return !version || version.isFinal || (actor !== null && canSeeWorkspace(db, actor, { id: row.game.teamId, eventId: row.game.eventId }));
}
