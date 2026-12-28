import { and, eq, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { eventSettings, games, participants, publicVotes, teamMembers } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { writeAudit } from "../audit/audit-log";
import { authorize, type Actor } from "../auth/authorization";
import { registerAttempt } from "../auth/rate-limit";
import { lockEditableEvent } from "../events/event-guard";
import { resolveVoterIdentity } from "./voter-identity";

const isVoteOpen = sql<boolean>`${eventSettings.publicVoteStartsAt} is not null and now() >= ${eventSettings.publicVoteStartsAt} and now() < ${eventSettings.publicVoteEndsAt}`;

export async function getVotingState(db: Database, eventId: string, voter: { userId?: string; anonymousId?: string }) {
  const [settings] = await db.select({
    isOpen: isVoteOpen, startsAt: eventSettings.publicVoteStartsAt, endsAt: eventSettings.publicVoteEndsAt, requiresLogin: eventSettings.publicVoteRequiresLogin,
  }).from(eventSettings).where(eq(eventSettings.eventId, eventId));
  if (!settings) return null;
  const key = voter.userId ? `user:${voter.userId}` : voter.anonymousId ? `anonymous:${voter.anonymousId}` : null;
  const [vote] = key ? await db.select({ gameId: publicVotes.gameId }).from(publicVotes).where(and(eq(publicVotes.eventId, eventId), eq(publicVotes.voterKey, key))) : [];
  return { ...settings, votedGameId: vote?.gameId ?? null };
}

/**
 * Etkinlik başına bir oy. Tekliği sayım değil benzersizlik kısıtı sağlar; aynı anda gelen istekler de ikinci oy
 * oluşturamaz (26.24). Oylar arttırılan bir sayaçta değil satır olarak durur, toplam her zaman satırlardan hesaplanır.
 */
export async function castVote(db: Database, gameId: string, voter: { userId?: string; anonymousId?: string }, ip: string | null) {
  await registerAttempt(db, { kind: "vote", email: voter.userId ?? `anonymous:${voter.anonymousId}`, ip });
  await db.transaction(async (tx) => {
    const [game] = await tx.select().from(games).where(eq(games.id, gameId));
    if (game?.status !== "published") throw new AppError("NOT_FOUND", "Oyun bulunamadı.");
    const { eventId } = game;
    await lockEditableEvent(tx, eventId);
    const [settings] = await tx.select({ isOpen: isVoteOpen, publicVoteRequiresLogin: eventSettings.publicVoteRequiresLogin }).from(eventSettings).where(eq(eventSettings.eventId, eventId));
    if (!settings?.isOpen) throw new AppError("CLOSED", "Halk oylaması şu an kapalı.");
    const identity = resolveVoterIdentity(voter, settings);
    if (identity.voterUserId) {
      const own = await tx.select({ id: teamMembers.id }).from(teamMembers).innerJoin(participants, eq(participants.id, teamMembers.participantId))
        .where(and(eq(teamMembers.teamId, game.teamId), eq(participants.userId, identity.voterUserId))).limit(1);
      if (own.length) throw new AppError("FORBIDDEN", "Kendi oyununa oy veremezsin.");
    }
    const [vote] = await tx.insert(publicVotes).values({ eventId, gameId, ...identity }).onConflictDoNothing().returning({ id: publicVotes.id });
    if (!vote) throw new AppError("CONFLICT", "Bu etkinlikte oyunu zaten kullandın.");
  });
}

export async function setVoteWindow(db: Database, actor: Actor, eventId: string, window: { startsAt: Date; endsAt: Date } | null) {
  authorize(actor, "competition.manage", { eventId });
  if (window && window.endsAt <= window.startsAt) throw new AppError("INVALID_INPUT", "Oylama bitişi başlangıcından sonra olmalı.");
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const [settings] = await tx.select().from(eventSettings).where(eq(eventSettings.eventId, eventId)).for("update");
    if (settings?.resultsAnnouncedAt && settings.resultsAnnouncedAt < (window?.endsAt ?? new Date())) throw new AppError("CONFLICT", "Oylama, sonuçların açıklanmasından önce bitmeli.");
    await tx.update(eventSettings).set({ publicVoteStartsAt: window?.startsAt ?? null, publicVoteEndsAt: window?.endsAt ?? null }).where(eq(eventSettings.eventId, eventId));
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "public_vote.window_set", targetTable: "event_settings", changes: { startsAt: window?.startsAt.toISOString() ?? null, endsAt: window?.endsAt.toISOString() ?? null } });
  });
}
