import { and, asc, desc, eq, isNotNull, isNull, ne, sql, type SQL } from "drizzle-orm";
import type { Database, Transaction } from "@/db/client";
import {
  applicationAnswers, applicationReviews, applications, applicationScores, departments, events, eventSettings, faculties, files, formFields,
  githubSnapshots, invitations, selectionCriteria, selectionDecisions, users,
} from "@/db/schema";
import { AppError, FieldErrors } from "@/lib/errors";
import { writeAudit } from "../audit/audit-log";
import { authorize, type Actor } from "../auth/authorization";
import { lockEditableEvent } from "../events/event-guard";
import { listSelectionCriteria } from "./criteria";

export const APPLICATIONS_PER_PAGE = 25;
export type ApplicationRow = typeof applications.$inferSelect;

/**
 * Bir değerlendiricinin puanı: her kriter kendi aralığında 0-1'e çevrilir, ağırlığıyla çarpılır (en fazla 100).
 * Bütün kriterleri puanlamamış değerlendirme ortalamaya girmez.
 */
const reviewScore = sql<string | null>`(select avg(t.total) from (
  select sum(c.weight * (s.score - c.min_score) / (c.max_score - c.min_score)) as total
  from application_reviews r join application_scores s on s.review_id = r.id join selection_criteria c on c.id = s.criterion_id
  where r.application_id = ${applications.id} group by r.id
  having count(*) = (select count(*) from selection_criteria k where k.event_id = ${applications.eventId})) t)`;

/** Önceki yıllarda aynı öğrenci numarasıyla reddedilmiş, e-postası doğrulanmış başvuru var mı (04.9). */
const previouslyRejected = sql<boolean>`exists (select 1 from applications p join events pe on pe.id = p.event_id
  where p.student_no = ${applications.studentNo} and p.status = 'rejected' and p.email_verified_at is not null and pe.year < ${events.year})`;
const gradeBonus = sql<string>`coalesce((${eventSettings.gradeBonusPoints} ->> ${applications.gradeYear}::text)::numeric, 0)`;
const rejectionBonus = sql<string>`case when ${previouslyRejected} then ${eventSettings.previousRejectionBonusPoints} else 0 end`;
const totalScore = sql<string | null>`round(${reviewScore} + ${gradeBonus} + ${rejectionBonus}, 2)`;

export type ApplicationFilter = {
  search?: string; status?: ApplicationRow["status"]; category?: ApplicationRow["category"]; gradeYear?: number;
  verified?: "yes" | "no"; previouslyRejected?: boolean; sort: "score" | "date" | "gpa" | "name"; page: number;
};

function whereFor(eventId: string, filter: Partial<ApplicationFilter>): SQL | undefined {
  const search = filter.search?.trim().toLocaleLowerCase("tr");
  return and(
    eq(applications.eventId, eventId),
    filter.status && eq(applications.status, filter.status), filter.category && eq(applications.category, filter.category),
    filter.gradeYear !== undefined ? eq(applications.gradeYear, filter.gradeYear) : undefined,
    filter.verified === "yes" ? and(isNotNull(applications.emailVerifiedAt), isNotNull(applications.studentVerifiedAt)) : undefined,
    filter.verified === "no" ? sql`(${applications.emailVerifiedAt} is null or ${applications.studentVerifiedAt} is null)` : undefined,
    filter.previouslyRejected ? previouslyRejected : undefined,
    search ? sql`position(${search} in lower(${applications.fullName} || ' ' || ${applications.studentNo} || ' ' || ${applications.email})) > 0` : undefined,
  );
}

const listColumns = {
  id: applications.id, fullName: applications.fullName, studentNo: applications.studentNo, email: applications.email, category: applications.category,
  gradeYear: applications.gradeYear, gpa: applications.gpa, status: applications.status, createdAt: applications.createdAt,
  emailVerifiedAt: applications.emailVerifiedAt, studentVerifiedAt: applications.studentVerifiedAt, department: departments.name,
  reviewCount: sql<number>`(select count(*)::int from application_reviews r where r.application_id = ${applications.id})`,
  previouslyRejected, reviewScore: sql<string | null>`round(${reviewScore}, 2)`, totalScore,
};
const joined = (db: Database | Transaction) => db.select(listColumns).from(applications)
  .innerJoin(events, eq(events.id, applications.eventId)).innerJoin(eventSettings, eq(eventSettings.eventId, applications.eventId))
  .innerJoin(departments, eq(departments.id, applications.departmentId)).$dynamic();

const ORDER = {
  score: [sql`${totalScore} desc nulls last`, asc(applications.createdAt)], date: [desc(applications.createdAt)],
  gpa: [sql`${applications.gpa} desc nulls last`], name: [asc(applications.fullName)],
} as const;

export async function listApplications(db: Database, actor: Actor, eventId: string, filter: ApplicationFilter) {
  authorize(actor, "applications.review", { eventId });
  const where = whereFor(eventId, filter);
  const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(applications).innerJoin(events, eq(events.id, applications.eventId)).where(where);
  const pageCount = Math.max(1, Math.ceil(total / APPLICATIONS_PER_PAGE));
  const page = Math.min(Math.max(1, filter.page), pageCount);
  const rows = await joined(db).where(where).orderBy(...ORDER[filter.sort], asc(applications.id)).limit(APPLICATIONS_PER_PAGE).offset((page - 1) * APPLICATIONS_PER_PAGE);
  return { rows, total, page, pageCount };
}

/** Seçime girebilecek adaylar, puan sırasıyla (04.11). Eşitlikte etkinliğin ayarı geçerlidir. */
export async function rankEligible(tx: Transaction, eventId: string, category: ApplicationRow["category"], settings: typeof eventSettings.$inferSelect) {
  const verified = settings.studentVerification === "organizer"
    ? isNotNull(applications.studentVerifiedAt)
    : sql`split_part(lower(${applications.email}), '@', 2) = any(select lower(d) from unnest(${eventSettings.studentEmailDomains}) d)`;
  const tie = settings.selectionTieBreaker === "higher_gpa" ? [sql`${applications.gpa} desc nulls last`, asc(applications.createdAt)] : [asc(applications.createdAt)];
  return joined(tx).where(and(
    eq(applications.eventId, eventId), eq(applications.category, category), ne(applications.status, "withdrawn"),
    isNotNull(applications.emailVerifiedAt), verified, sql`${totalScore} is not null`,
  )).orderBy(sql`${totalScore} desc`, ...tie, asc(applications.id));
}

/** Dışa aktarma (04.14). Kişisel veri içerdiği için kaydı tutulur. */
export async function exportApplications(db: Database, actor: Actor, eventId: string, filter: Partial<ApplicationFilter>) {
  authorize(actor, "applications.review", { eventId });
  const rows = await joined(db).where(whereFor(eventId, filter)).orderBy(...ORDER.score, asc(applications.id));
  await writeAudit(db, { actorId: actor.userId, eventId, action: "applications.exported", targetTable: "applications", changes: { count: rows.length } });
  return rows;
}

async function findApplication(db: Database, applicationId: string) {
  const [row] = await db.select().from(applications).where(eq(applications.id, applicationId));
  if (!row) throw new AppError("NOT_FOUND", "Başvuru bulunamadı.");
  return row;
}

export async function getApplicationForReview(db: Database, actor: Actor, eventId: string, applicationId: string) {
  authorize(actor, "applications.review", { eventId });
  const [row] = await db.select({
    application: applications, department: departments.name, faculty: faculties.name, transcript: { id: files.id, name: files.originalName },
    previouslyRejected, reviewScore: sql<string | null>`round(${reviewScore}, 2)`, gradeBonus, rejectionBonus, totalScore,
  }).from(applications).innerJoin(events, eq(events.id, applications.eventId)).innerJoin(eventSettings, eq(eventSettings.eventId, applications.eventId))
    .innerJoin(departments, eq(departments.id, applications.departmentId)).innerJoin(faculties, eq(faculties.id, departments.facultyId))
    .leftJoin(files, eq(files.id, applications.transcriptFileId))
    .where(and(eq(applications.id, applicationId), eq(applications.eventId, eventId)));
  if (!row) throw new AppError("NOT_FOUND", "Başvuru bulunamadı.");
  const [answers, criteria, [ownReview], [github], decisions, [invitation]] = await Promise.all([
    db.select({ label: formFields.label, value: applicationAnswers.value }).from(applicationAnswers)
      .innerJoin(formFields, eq(formFields.id, applicationAnswers.formFieldId)).where(eq(applicationAnswers.applicationId, applicationId)).orderBy(asc(formFields.position)),
    listSelectionCriteria(db, eventId),
    db.select().from(applicationReviews).where(and(eq(applicationReviews.applicationId, applicationId), eq(applicationReviews.reviewerId, actor.userId))),
    db.select().from(githubSnapshots).where(eq(githubSnapshots.applicationId, applicationId)).orderBy(desc(githubSnapshots.fetchedAt)).limit(1),
    db.select({ id: selectionDecisions.id, outcome: selectionDecisions.outcome, rank: selectionDecisions.rank, isManual: selectionDecisions.isManual, reason: selectionDecisions.reason,
      createdAt: selectionDecisions.createdAt, supersededAt: selectionDecisions.supersededAt, decidedBy: users.fullName })
      .from(selectionDecisions).innerJoin(users, eq(users.id, selectionDecisions.decidedBy)).where(eq(selectionDecisions.applicationId, applicationId)).orderBy(desc(selectionDecisions.createdAt)),
    db.select().from(invitations).where(eq(invitations.applicationId, applicationId)).orderBy(desc(invitations.createdAt)).limit(1),
  ]);
  const ownScores = ownReview ? await db.select().from(applicationScores).where(eq(applicationScores.reviewId, ownReview.id)) : [];
  const isOwnComplete = criteria.length > 0 && ownScores.length === criteria.length;
  // Bağımsız kalsın diye diğerlerinin puanı, kişi kendi puanını tamamlamadan gösterilmez; notları hiç gösterilmez.
  const others = isOwnComplete ? await db.select({
    reviewer: users.fullName, total: sql<string>`round(sum(${selectionCriteria.weight} * (${applicationScores.score} - ${selectionCriteria.minScore}) / (${selectionCriteria.maxScore} - ${selectionCriteria.minScore})), 2)`,
  }).from(applicationReviews).innerJoin(users, eq(users.id, applicationReviews.reviewerId)).innerJoin(applicationScores, eq(applicationScores.reviewId, applicationReviews.id))
    .innerJoin(selectionCriteria, eq(selectionCriteria.id, applicationScores.criterionId))
    .where(and(eq(applicationReviews.applicationId, applicationId), ne(applicationReviews.reviewerId, actor.userId))).groupBy(applicationReviews.id, users.fullName) : [];
  return {
    ...row, answers, criteria, github: github ?? null, decisions, invitation: invitation ?? null, isOwnComplete, others,
    // Toplam puan da diğerlerinin puanını belli eder.
    totalScore: isOwnComplete ? row.totalScore : null, reviewScore: isOwnComplete ? row.reviewScore : null,
    own: { note: ownReview?.privateNote ?? "", scores: Object.fromEntries(ownScores.map((s) => [s.criterionId, s.score])) as Record<string, string> },
  };
}

/** Her organizatör yalnızca kendi değerlendirmesini yazar (04.5, 04.6). */
export async function saveReview(db: Database, actor: Actor, applicationId: string, input: { scores: Record<string, number>; note: string | null }) {
  const { eventId } = await findApplication(db, applicationId);
  authorize(actor, "applications.review", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const [application] = await tx.select().from(applications).where(eq(applications.id, applicationId)).for("update");
    if (!application.emailVerifiedAt || application.status === "withdrawn") throw new AppError("CONFLICT", "Bu başvuru değerlendirmeye açık değil.");
    const criteria = await tx.select().from(selectionCriteria).where(eq(selectionCriteria.eventId, eventId)).for("share");
    if (!criteria.length) throw new AppError("CONFLICT", "Önce değerlendirme kriterlerini ekle.");
    const errors: Record<string, string> = {};
    for (const c of criteria) {
      const value = input.scores[c.id];
      if (value === undefined || Number.isNaN(value) || value < Number(c.minScore) || value > Number(c.maxScore)) {
        errors[`puan_${c.id}`] = `${Number(c.minScore)}-${Number(c.maxScore)} arası bir puan ver.`;
      }
    }
    if (Object.keys(errors).length) throw new FieldErrors(errors);
    const [review] = await tx.insert(applicationReviews).values({ eventId, applicationId, reviewerId: actor.userId, privateNote: input.note })
      .onConflictDoUpdate({ target: [applicationReviews.applicationId, applicationReviews.reviewerId], set: { privateNote: input.note } }).returning();
    for (const c of criteria) {
      const score = String(input.scores[c.id]);
      await tx.insert(applicationScores).values({ eventId, reviewId: review.id, criterionId: c.id, score })
        .onConflictDoUpdate({ target: [applicationScores.reviewId, applicationScores.criterionId], set: { score } });
    }
    if (application.status === "submitted") await tx.update(applications).set({ status: "under_review" }).where(eq(applications.id, applicationId));
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "application.reviewed", targetTable: "applications", targetId: applicationId });
  });
}

/** Organizatör transkripti inceleyip öğrenciliği onaylar; öğrenci bilgi sistemine bağlantı yoktur (03.18). */
export async function setStudentVerified(db: Database, actor: Actor, applicationId: string, isVerified: boolean) {
  const { eventId } = await findApplication(db, applicationId);
  authorize(actor, "applications.review", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const [row] = await tx.update(applications).set(isVerified ? { studentVerifiedAt: sql`now()`, studentVerifiedBy: actor.userId } : { studentVerifiedAt: null, studentVerifiedBy: null })
      .where(and(eq(applications.id, applicationId), isVerified ? isNotNull(applications.transcriptFileId) : ne(applications.status, "selected"))).returning();
    if (!row) throw new AppError("CONFLICT", isVerified ? "Transkript olmadan öğrencilik onaylanamaz." : "Seçilmiş adayın onayı kaldırılamaz.");
    await writeAudit(tx, { actorId: actor.userId, eventId, action: isVerified ? "application.student_verified" : "application.student_unverified", targetTable: "applications", targetId: applicationId });
  });
}

/** Bütün etkinliklerde aynı numarayla yapılmış geçerli kararı olmayan başvuru sayısı; panelde özet için. */
export const countWaitingReview = (db: Database, eventId: string) =>
  db.$count(applications, and(eq(applications.eventId, eventId), isNotNull(applications.emailVerifiedAt), isNull(applications.studentVerifiedAt)));
