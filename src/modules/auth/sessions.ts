import { and, desc, eq, gt, isNull, ne, sql } from "drizzle-orm";
import type { Database, Transaction } from "@/db/client";
import { eventRoles, sessions, systemSettings, twoFactorCredentials, users } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { writeAudit } from "../audit/audit-log";
import { authorize, type Actor } from "./authorization";
import { SESSION_ABSOLUTE_HOURS, SESSION_IDLE_MINUTES } from "./config";
import { createSecretToken, hashSecretToken } from "./secret-token";

export type ClientInfo = { ip: string | null; userAgent: string | null };

// Süreler veritabanı saatiyle hesaplanır; uygulama sunucusunun saati kaysa da sonuç değişmez.
const isLive = and(
  isNull(sessions.revokedAt),
  gt(sessions.expiresAt, sql`now()`),
  gt(sessions.lastSeenAt, sql`now() - make_interval(mins => ${SESSION_IDLE_MINUTES})`),
);

/** Her girişte yeni belirteç üretilir. Dönen değer yalnızca çereze yazılır. */
export async function createSession(tx: Transaction, userId: string, client: ClientInfo) {
  const token = createSecretToken();
  await tx.insert(sessions).values({
    userId,
    tokenHash: hashSecretToken(token),
    expiresAt: sql`now() + make_interval(hours => ${SESSION_ABSOLUTE_HOURS})`,
    ip: client.ip,
    userAgent: client.userAgent?.slice(0, 300),
  });
  return token;
}

/** Geçersiz, süresi dolmuş, iptal edilmiş veya pasif hesaba ait oturumda `null` döner. */
export async function resolveActor(db: Database, token: string): Promise<Actor | null> {
  const [row] = await db.select({
    sessionId: sessions.id,
    userId: users.id,
    fullName: users.fullName,
    email: users.email,
    isSystemAdmin: users.isSystemAdmin,
    mustChangePassword: users.mustChangePassword,
    lacksRequiredTwoFactor: sql<boolean>`coalesce((select ${systemSettings.requireStaffTwoFactor} from ${systemSettings}), false)
      and not exists (select 1 from ${twoFactorCredentials} c where c.user_id = ${users.id} and c.confirmed_at is not null)`,
    needsTouch: sql<boolean>`${sessions.lastSeenAt} < now() - interval '1 minute'`,
  }).from(sessions).innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hashSecretToken(token)), isLive, eq(users.status, "active")));
  if (!row) return null;

  const { needsTouch, lacksRequiredTwoFactor, ...person } = row;
  if (needsTouch) {
    await db.update(sessions).set({ lastSeenAt: sql`now()` }).where(and(eq(sessions.id, row.sessionId), isLive));
  }
  const roles = await db.select({ eventId: eventRoles.eventId, role: eventRoles.role }).from(eventRoles)
    .where(and(eq(eventRoles.userId, row.userId), isNull(eventRoles.revokedAt)));
  const isStaff = person.isSystemAdmin || roles.some((r) => r.role === "organizer");
  return { ...person, roles, mustEnableTwoFactor: lacksRequiredTwoFactor && isStaff };
}

export const listOwnSessions = (db: Database, actor: Actor) =>
  db.select({
    id: sessions.id, ip: sessions.ip, userAgent: sessions.userAgent,
    createdAt: sessions.createdAt, lastSeenAt: sessions.lastSeenAt,
  }).from(sessions).where(and(eq(sessions.userId, actor.userId), isLive)).orderBy(desc(sessions.lastSeenAt));

export async function revokeSession(db: Database, actor: Actor, sessionId: string) {
  await db.transaction(async (tx) => {
    const [target] = await tx.select({ ownerId: sessions.userId }).from(sessions).where(eq(sessions.id, sessionId));
    // Başkasının oturumu ile var olmayan oturum aynı yanıtı alır.
    if (!target || target.ownerId !== actor.userId) throw new AppError("NOT_FOUND", "Oturum bulunamadı.");
    authorize(actor, "session.revoke", target);
    const revoked = await tx.update(sessions).set({ revokedAt: sql`now()` })
      .where(and(eq(sessions.id, sessionId), isNull(sessions.revokedAt))).returning({ id: sessions.id });
    if (revoked.length) {
      await writeAudit(tx, { actorId: actor.userId, action: "session.revoked", targetTable: "sessions", targetId: sessionId });
    }
  });
}

/** Kullanıcının oturumlarını kapatır; `exceptSessionId` verilirse o açık kalır. */
export async function revokeUserSessions(tx: Transaction, userId: string, exceptSessionId?: string) {
  const revoked = await tx.update(sessions).set({ revokedAt: sql`now()` })
    .where(and(
      eq(sessions.userId, userId), isNull(sessions.revokedAt),
      exceptSessionId ? ne(sessions.id, exceptSessionId) : undefined,
    )).returning({ id: sessions.id });
  return revoked.length;
}

export async function revokeOwnSessions(db: Database, actor: Actor, options: { keepCurrent: boolean }) {
  await db.transaction(async (tx) => {
    const count = await revokeUserSessions(tx, actor.userId, options.keepCurrent ? actor.sessionId : undefined);
    await writeAudit(tx, {
      actorId: actor.userId, action: "session.all_revoked", targetTable: "users", targetId: actor.userId, changes: { count },
    });
  });
}

/** Çıkış: şifre değişimi beklenirken de çalışır, bu yüzden yetki katmanından geçmez. */
export async function endSession(db: Database, token: string) {
  await db.transaction(async (tx) => {
    const [ended] = await tx.update(sessions).set({ revokedAt: sql`now()` })
      .where(and(eq(sessions.tokenHash, hashSecretToken(token)), isNull(sessions.revokedAt)))
      .returning({ id: sessions.id, userId: sessions.userId });
    if (ended) {
      await writeAudit(tx, { actorId: ended.userId, action: "auth.logout", targetTable: "sessions", targetId: ended.id });
    }
  });
}
