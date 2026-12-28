import { and, eq, gt, sql } from "drizzle-orm";
import type { Database, Transaction } from "@/db/client";
import { loginAttempts } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { ATTEMPT_LIMITS, ATTEMPT_WINDOW_MINUTES } from "./config";

type Attempt = { kind: keyof typeof ATTEMPT_LIMITS; email: string; ip: string | null };

/**
 * Denemeyi önce kaydeder, sonra sayar. Böylece aynı anda gelen istekler birbirini görür ve
 * sınır paralel denemeyle aşılamaz. Sınır, hesap var olsa da olmasa da aynı işler.
 */
export async function registerAttempt(db: Database, { kind, email, ip }: Attempt) {
  const [attempt] = await db.insert(loginAttempts).values({ kind, email, ip, succeeded: false })
    .returning({ id: loginAttempts.id });

  const recentFailure = and(
    eq(loginAttempts.kind, kind),
    eq(loginAttempts.succeeded, false),
    gt(loginAttempts.createdAt, sql`now() - make_interval(mins => ${ATTEMPT_WINDOW_MINUTES})`),
  );
  const [byEmail, byIp] = await Promise.all([
    db.$count(loginAttempts, and(recentFailure, sql`lower(${loginAttempts.email}) = ${email}`)),
    ip ? db.$count(loginAttempts, and(recentFailure, eq(loginAttempts.ip, ip))) : 0,
  ]);

  if (byEmail > ATTEMPT_LIMITS[kind].perEmail || byIp > ATTEMPT_LIMITS[kind].perIp) {
    // Reddedilen istek sayılmaz; aksi halde saldırgan hesabı süresiz kilitli tutabilirdi.
    await db.delete(loginAttempts).where(eq(loginAttempts.id, attempt.id));
    throw new AppError(
      "TOO_MANY_ATTEMPTS",
      `Çok fazla deneme yapıldı. ${ATTEMPT_WINDOW_MINUTES} dakika sonra tekrar dene.`,
    );
  }
  return attempt.id;
}

/** Başarılı işlem o e-postanın hata sayacını sıfırlar; IP sayacına dokunmaz. */
export async function markAttemptSucceeded(tx: Transaction, attemptId: string, { kind, email }: Attempt) {
  await tx.update(loginAttempts).set({ succeeded: true }).where(eq(loginAttempts.id, attemptId));
  await clearFailures(tx, kind, email);
}

export async function clearFailures(tx: Transaction, kind: Attempt["kind"], email: string) {
  await tx.delete(loginAttempts).where(and(
    eq(loginAttempts.kind, kind), eq(loginAttempts.succeeded, false), sql`lower(${loginAttempts.email}) = ${email}`,
  ));
}
