import { and, asc, eq, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { twoFactorCredentials, users } from "@/db/schema";
import { normalizeEmail } from "@/lib/email-address";
import { AppError } from "@/lib/errors";
import { writeAudit } from "../audit/audit-log";
import { expireOpenTokens, sendAccountLink } from "../auth/account-links";
import { authorize, type Actor } from "../auth/authorization";
import { revokeUserSessions } from "../auth/sessions";

export const USERS_PER_PAGE = 20;

// Türkçe harfler sadeleştirilir: "ilker isik" araması "İlker Işık" kaydını bulur.
// "İ" küçülünce "i" ve birleşen nokta (U+0307) olur; karşılığı olmayan son karakter silinir.
const FOLD_FROM = "ışçğöü\u0307";
const FOLD_TO = "iscgou";
const foldForSearch = (text: string) =>
  [...text.toLowerCase()].map((c) => (FOLD_FROM.includes(c) ? FOLD_TO[FOLD_FROM.indexOf(c)] ?? "" : c)).join("");
const matchesSearch = (search: string) => {
  const folded = foldForSearch(search.trim());
  if (!folded) return undefined;
  const haystack = sql`translate(lower(${users.fullName} || ' ' || ${users.email}), ${FOLD_FROM}, ${FOLD_TO})`;
  // `position` kullanılır; aranan metindeki % ve _ özel anlam taşımaz.
  return sql`position(${folded} in ${haystack}) > 0`;
};

export async function listUsers(db: Database, actor: Actor, query: { search: string; page: number }) {
  authorize(actor, "users.manage");
  const where = matchesSearch(query.search);
  const total = await db.$count(users, where);
  const pageCount = Math.max(1, Math.ceil(total / USERS_PER_PAGE));
  const page = Math.min(Math.max(1, query.page), pageCount);
  const rows = await db.select({
    id: users.id, fullName: users.fullName, email: users.email, status: users.status,
    isSystemAdmin: users.isSystemAdmin, isActivated: sql<boolean>`${users.passwordHash} is not null`,
    hasTwoFactor: sql<boolean>`${twoFactorCredentials.confirmedAt} is not null`,
  }).from(users).leftJoin(twoFactorCredentials, eq(twoFactorCredentials.userId, users.id)).where(where).orderBy(asc(users.fullName), asc(users.id))
    .limit(USERS_PER_PAGE).offset((page - 1) * USERS_PER_PAGE);
  return { rows, total, page, pageCount };
}

/** Şifre belirlenmez; kişi e-postasındaki süreli bağlantıyla kendisi belirler. */
export async function createUser(
  db: Database, actor: Actor, input: { fullName: string; email: string }, appUrl: string,
) {
  authorize(actor, "users.manage");
  await db.transaction(async (tx) => {
    const [user] = await tx.insert(users).values({ fullName: input.fullName, email: normalizeEmail(input.email) })
      .onConflictDoNothing().returning({ id: users.id, email: users.email, fullName: users.fullName });
    if (!user) throw new AppError("CONFLICT", "Bu e-postayla bir hesap zaten var.");
    await sendAccountLink(tx, user, "account_activation", appUrl);
    await writeAudit(tx, { actorId: actor.userId, action: "user.created", targetTable: "users", targetId: user.id });
  });
}

export async function resendActivation(db: Database, actor: Actor, userId: string, appUrl: string) {
  authorize(actor, "users.manage");
  await db.transaction(async (tx) => {
    const [user] = await tx.select({ id: users.id, email: users.email, fullName: users.fullName, status: users.status, passwordHash: users.passwordHash })
      .from(users).where(eq(users.id, userId)).for("update");
    if (!user) throw new AppError("NOT_FOUND", "Kullanıcı bulunamadı.");
    if (user.passwordHash || user.status !== "active") {
      throw new AppError("CONFLICT", "Bu hesap etkinleştirme beklemiyor.");
    }
    await sendAccountLink(tx, user, "account_activation", appUrl);
    await writeAudit(tx, { actorId: actor.userId, action: "user.activation_resent", targetTable: "users", targetId: user.id });
  });
}

export async function setUserStatus(db: Database, actor: Actor, userId: string, status: "active" | "inactive") {
  authorize(actor, "users.manage");
  await db.transaction(async (tx) => {
    if (status === "inactive") {
      // Etkin yöneticiler sırayla kilitlenir: iki yönetici birbirini aynı anda pasifleştirse de biri kalır.
      const admins = await tx.select({ id: users.id }).from(users)
        .where(and(eq(users.isSystemAdmin, true), eq(users.status, "active"))).orderBy(asc(users.id)).for("update");
      if (admins.length <= 1 && admins[0]?.id === userId) {
        throw new AppError("LAST_ADMIN", "Son etkin sistem yöneticisi pasifleştirilemez.");
      }
    }
    const [user] = await tx.select({ status: users.status }).from(users).where(eq(users.id, userId)).for("update");
    if (!user) throw new AppError("NOT_FOUND", "Kullanıcı bulunamadı.");
    if (user.status === status) return;
    await tx.update(users).set({ status }).where(eq(users.id, userId));
    if (status === "inactive") {
      await revokeUserSessions(tx, userId);
      await expireOpenTokens(tx, userId);
    }
    await writeAudit(tx, {
      actorId: actor.userId, targetTable: "users", targetId: userId,
      action: status === "active" ? "user.activated" : "user.deactivated",
    });
  });
}
