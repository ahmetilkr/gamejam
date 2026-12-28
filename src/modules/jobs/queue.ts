import { and, eq, lte, or, sql } from "drizzle-orm";
import type { Database, Transaction } from "@/db/client";
import { jobs } from "@/db/schema";
import { logUnexpectedError } from "@/lib/log-error";

/** Arka plan işleri ve taşıdıkları veri. */
export type JobPayloads = {
  "invitation.expire": { invitationId: string };
  "invitation.remind": { invitationId: string };
  "application.remind": { eventId: string };
  "session.remind": { sessionId: string };
  "attendance.warn": { sessionId: string };
  "topic.reveal": { eventId: string };
  "submission.remind": { eventId: string; hours: number };
  "jury.remind": { eventId: string };
  "results.announce": { eventId: string };
  "announcement.publish": { announcementId: string };
  "certificates.issue": { eventId: string };
  "github.fetch": { applicationId: string };
};
export type JobType = keyof JobPayloads;
export type JobHandlers = { [T in JobType]: (payload: JobPayloads[T]) => Promise<void> };
export type JobOptions = { runAt?: Date; key: string };

const MAX_ATTEMPTS = 5;
const LEASE_MINUTES = 10;

/** Aynı anahtar iki kez eklenirse iş bir kez yapılır; bekleyen işin zamanı güncellenir. */
export async function enqueueJob<T extends JobType>(tx: Transaction | Database, type: T, payload: JobPayloads[T], { runAt, key }: JobOptions) {
  await tx.insert(jobs).values({ type, payload, runAt: runAt ?? sql`now()`, idempotencyKey: key })
    .onConflictDoUpdate({ target: jobs.idempotencyKey, set: { runAt: runAt ?? sql`now()`, payload }, setWhere: eq(jobs.status, "pending") });
}

/**
 * Zamanı gelen bir işi çalıştırır. İşleyiciler durumu yeniden okur; bu yüzden iki kez çalışmaları zarar vermez.
 * Yarıda kalan iş 10 dakika sonra yeniden alınır.
 */
export async function runNextJob(db: Database, handlers: JobHandlers) {
  const [job] = await db.update(jobs).set({
    status: "running", attempts: sql`${jobs.attempts} + 1`, runAt: sql`now() + make_interval(mins => ${LEASE_MINUTES})`,
  }).where(eq(jobs.id, db.select({ id: jobs.id }).from(jobs).where(and(
    or(eq(jobs.status, "pending"), eq(jobs.status, "running")), lte(jobs.runAt, sql`now()`),
  )).orderBy(jobs.runAt).limit(1).for("update", { skipLocked: true }))).returning();
  if (!job) return null;
  try {
    const handler = handlers[job.type as JobType] as ((payload: unknown) => Promise<void>) | undefined;
    if (!handler) throw new Error(`Bilinmeyen iş: ${job.type}`);
    await handler(job.payload);
    await db.update(jobs).set({ status: "succeeded", lastError: null }).where(eq(jobs.id, job.id));
  } catch (error) {
    logUnexpectedError(`job ${job.type}`, error);
    await db.update(jobs).set({
      status: job.attempts >= MAX_ATTEMPTS ? "failed" : "pending", lastError: (error instanceof Error ? error.name : "Hata"),
      runAt: sql`now() + make_interval(mins => ${2 ** (job.attempts - 1)})`,
    }).where(eq(jobs.id, job.id));
  }
  return job.type;
}
