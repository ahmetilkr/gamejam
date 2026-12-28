import { and, eq, inArray, lt, ne, or, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { applicationAnswers, applicationReviews, applications, emailOutbox, eventArchives, eventSettings, githubSnapshots, loginAttempts, oneTimeTokens, sessions } from "@/db/schema";
import { writeAudit } from "../audit/audit-log";
import { releaseFile } from "../files/uploads";

export const SECURITY_RECORD_DAYS = 30;
export const EMAIL_CONTENT_DAYS = 180;
const olderThan = (days: number) => sql`now() - make_interval(days => ${days})`;

/**
 * Arşivlenen etkinlikte saklama süresi dolunca başvurunun kişisel verileri silinir. Öğrenci numarası, bölüm, sınıf ve
 * sonuç kalır: önceki yılın başvurusu tanınır ve raporlar bozulmaz (aydınlatma metniyle aynı). Yarıda kalırsa sonraki turda sürer.
 */
export async function removeExpiredPersonalData(db: Database) {
  const due = await db.select({ eventId: eventArchives.eventId }).from(eventArchives).innerJoin(eventSettings, eq(eventSettings.eventId, eventArchives.eventId))
    .where(and(sql`${eventArchives.archivedAt} < now() - make_interval(months => ${eventSettings.personalDataRetentionMonths})`,
      sql`exists (select 1 from ${applications} a where a.event_id = ${eventArchives.eventId} and a.phone <> '')`));
  let removed = 0;
  for (const { eventId } of due) {
    removed += await db.transaction(async (tx) => {
      const rows = await tx.select({ id: applications.id, fileId: applications.transcriptFileId }).from(applications).where(and(eq(applications.eventId, eventId), ne(applications.phone, ""))).for("update");
      const ids = rows.map((r) => r.id);
      if (!ids.length) return 0;
      await tx.update(applications).set({
        fullName: "Silinmiş aday", phone: "", email: sql`'silindi-' || ${applications.id} || '@silindi.invalid'`, gpa: null, transcriptFileId: null, githubUrl: null, portfolioUrl: null, experience: null, tools: null, motivation: null,
      }).where(inArray(applications.id, ids));
      await tx.delete(applicationAnswers).where(inArray(applicationAnswers.applicationId, ids));
      await tx.delete(githubSnapshots).where(inArray(githubSnapshots.applicationId, ids));
      await tx.update(applicationReviews).set({ privateNote: null }).where(inArray(applicationReviews.applicationId, ids));
      for (const { fileId } of rows) if (fileId) await releaseFile(tx, fileId);
      await writeAudit(tx, { actorId: null, eventId, action: "applications.personal_data_removed", targetTable: "applications", changes: { count: ids.length } });
      return ids.length;
    });
  }
  return removed;
}

/** Süresi geçmiş güvenlik kayıtları silinir, eski e-postaların alıcısı ve metni boşaltılır. */
export async function removeOldSecurityRecords(db: Database) {
  const limit = olderThan(SECURITY_RECORD_DAYS);
  await db.delete(loginAttempts).where(lt(loginAttempts.createdAt, limit));
  await db.delete(sessions).where(or(lt(sessions.expiresAt, limit), lt(sessions.revokedAt, limit)));
  await db.delete(oneTimeTokens).where(or(lt(oneTimeTokens.expiresAt, limit), lt(oneTimeTokens.usedAt, limit)));
  await db.update(emailOutbox).set({ recipient: "silindi", body: "" }).where(and(lt(emailOutbox.sentAt, olderThan(EMAIL_CONTENT_DAYS)), ne(emailOutbox.body, "")));
}
