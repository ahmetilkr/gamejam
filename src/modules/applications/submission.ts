import { and, eq, gt, ne, sql } from "drizzle-orm";
import type { Database, Transaction } from "@/db/client";
import {
  applicationAnswers, applicationReviews, applications, departments, eventPhases, events, eventSettings, faculties, files, githubSnapshots,
  invitations, oneTimeTokens, selectionDecisions,
} from "@/db/schema";
import { normalizeEmail } from "@/lib/email-address";
import { AppError, FieldErrors } from "@/lib/errors";
import { formatDateTime } from "@/lib/labels";
import { writeAudit } from "../audit/audit-log";
import { registerAttempt } from "../auth/rate-limit";
import { createSecretToken, hashSecretToken } from "../auth/secret-token";
import { queueTemplateEmail } from "../email/templates";
import { lockEditableEvent } from "../events/event-guard";
import { isPhaseOpen } from "../events/public-page";
import { getStorage, type FileStorage } from "../files/storage";
import { claimUpload } from "../files/uploads";
import { enqueueJob } from "../jobs/queue";
import { assertApplicationOpen } from "./application-period";
import { listFormFields, parseAnswers } from "./form-fields";

export const DEFAULT_STUDENT_DOMAINS = ["ogr.balikesir.edu.tr", "balikesir.edu.tr"];
/** Takip bağlantısı sonuçlar açıklanana kadar işe yaramalıdır. */
const ACCESS_DAYS = 120;

export type ApplicantDetails = {
  fullName: string; phone: string; departmentId: string; gradeYear: number; gpa: string; category: "programmer" | "designer";
};
type Answers = Record<string, unknown>;
type Client = { ip: string | null };

export async function getStudentDomains(db: Database | Transaction, eventId: string) {
  const [settings] = await db.select({ domains: eventSettings.studentEmailDomains }).from(eventSettings).where(eq(eventSettings.eventId, eventId));
  return settings?.domains.length ? settings.domains : DEFAULT_STUDENT_DOMAINS;
}

async function createAccessLink(tx: Transaction, applicationId: string, appUrl: string) {
  const token = createSecretToken();
  const [row] = await tx.insert(oneTimeTokens).values({
    applicationId, purpose: "application_access", tokenHash: hashSecretToken(token), expiresAt: sql`now() + make_interval(days => ${ACCESS_DAYS})`,
  }).returning({ id: oneTimeTokens.id });
  const url = new URL("/basvurum/ac", appUrl);
  url.searchParams.set("token", token);
  return { url: url.toString(), tokenId: row.id, token };
}

const isUniqueViolation = (error: unknown) => (error as { cause?: { code?: string } })?.cause?.code === "23505";
const duplicate = () => new AppError("CONFLICT", "Bu öğrenci numarası veya e-postayla başvuru var. Güncellemek için başvuru bağlantını iste.");
export const normalizeStudentNo = (value: string) => value.trim().toUpperCase();

async function assertDepartment(tx: Transaction, departmentId: string) {
  if (!(await tx.$count(departments, eq(departments.id, departmentId)))) throw new FieldErrors({ departmentId: "Listeden bölüm seç." });
}

async function saveAnswers(tx: Transaction, eventId: string, applicationId: string, answers: { formFieldId: string; value: unknown }[]) {
  await tx.delete(applicationAnswers).where(eq(applicationAnswers.applicationId, applicationId));
  if (answers.length) await tx.insert(applicationAnswers).values(answers.map((a) => ({ ...a, eventId, applicationId })));
}

/** Doğrulanmamış başvuruyu siler; başkasının numarasını yazan kişi gerçek öğrenciyi engelleyemez. */
async function removeUnverified(tx: Transaction, eventId: string, studentNo: string, email: string) {
  const stale = await tx.select({ id: applications.id, fileId: applications.transcriptFileId }).from(applications).where(and(
    eq(applications.eventId, eventId), sql`${applications.emailVerifiedAt} is null`,
    sql`(${applications.studentNo} = ${studentNo} or lower(${applications.email}) = ${email})`,
  )).for("update");
  const keys: string[] = [];
  for (const { id, fileId } of stale) {
    await tx.delete(oneTimeTokens).where(eq(oneTimeTokens.applicationId, id));
    await tx.delete(applicationAnswers).where(eq(applicationAnswers.applicationId, id));
    await tx.delete(githubSnapshots).where(eq(githubSnapshots.applicationId, id));
    if (await tx.$count(applicationReviews, eq(applicationReviews.applicationId, id))) throw duplicate();
    if (await tx.$count(selectionDecisions, eq(selectionDecisions.applicationId, id))) throw duplicate();
    await tx.delete(applications).where(eq(applications.id, id));
    keys.push(...(await removeFile(tx, fileId)));
  }
  return keys;
}

async function removeFile(tx: Transaction, fileId: string | null) {
  if (!fileId) return [];
  const [file] = await tx.delete(files).where(eq(files.id, fileId)).returning({ key: files.storageKey });
  return file ? [file.key] : [];
}

export async function submitApplication(
  db: Database,
  input: { eventId: string; email: string; studentNo: string; transcriptToken: string; details: ApplicantDetails; answers: Answers },
  client: Client, appUrl: string, storage: FileStorage = getStorage(),
) {
  const { eventId, details } = input;
  const email = normalizeEmail(input.email);
  const studentNo = normalizeStudentNo(input.studentNo);
  const domains = await getStudentDomains(db, eventId);
  if (!domains.includes(email.slice(email.lastIndexOf("@") + 1))) {
    throw new FieldErrors({ email: `Üniversite e-postanı yaz (${domains.map((d) => `@${d}`).join(", ")}).` });
  }
  await registerAttempt(db, { kind: "application", email, ip: client.ip });
  let staleKeys: string[] = [];
  try {
    await db.transaction(async (tx) => {
      const event = await lockEditableEvent(tx, eventId);
      const phase = await assertApplicationOpen(tx, eventId);
      const { columns, answers } = parseAnswers(await listFormFields(tx, eventId, { onlyVisible: true }), input.answers);
      await assertDepartment(tx, details.departmentId);
      staleKeys = await removeUnverified(tx, eventId, studentNo, email);
      const transcript = await claimUpload(tx, null, { token: input.transcriptToken, purpose: "transcript", eventId });
      const [application] = await tx.insert(applications).values({
        eventId, email, studentNo, ...details, ...columns, transcriptFileId: transcript.id, privacyAcceptedAt: sql`now()`,
      }).returning();
      await saveAnswers(tx, eventId, application.id, answers);
      const link = await createAccessLink(tx, application.id, appUrl);
      await queueTemplateEmail(tx, {
        key: "application_received", eventId, recipient: email, idempotencyKey: `application_received:${link.tokenId}`,
        variables: { ad: details.fullName, etkinlik: event.name, baglanti: link.url },
      });
      // Kapanıştan bir gün önce, hâlâ doğrulanmamış başvurulara hatırlatma gider.
      await enqueueJob(tx, "application.remind", { eventId }, { runAt: new Date(phase.endsAt.getTime() - 86_400_000), key: `application.remind:${eventId}` });
      await writeAudit(tx, { eventId, action: "application.submitted", targetTable: "applications", targetId: application.id });
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicate();
    throw error;
  }
  await Promise.all(staleKeys.map((key) => storage.remove(key)));
}

const usableAccess = (token: string) => and(
  eq(oneTimeTokens.tokenHash, hashSecretToken(token)), eq(oneTimeTokens.purpose, "application_access"), gt(oneTimeTokens.expiresAt, sql`now()`),
);

/** Bağlantıyı açan kişi e-postanın sahibidir; ilk açılışta e-posta doğrulanmış sayılır (03.17). */
export async function openApplicationLink(db: Database, token: string) {
  return db.transaction(async (tx) => {
    const [access] = await tx.update(oneTimeTokens).set({ usedAt: sql`coalesce(${oneTimeTokens.usedAt}, now())` }).where(usableAccess(token))
      .returning({ applicationId: oneTimeTokens.applicationId });
    if (!access?.applicationId) throw new AppError("INVALID_TOKEN", "Bağlantı geçersiz veya süresi dolmuş. Yeni bağlantı iste.");
    const [verified] = await tx.update(applications).set({ emailVerifiedAt: sql`now()` })
      .where(and(eq(applications.id, access.applicationId), sql`${applications.emailVerifiedAt} is null`)).returning({ id: applications.id, eventId: applications.eventId });
    if (verified) await writeAudit(tx, { eventId: verified.eventId, action: "application.email_verified", targetTable: "applications", targetId: verified.id });
    return access.applicationId;
  });
}

/** Başvurunun yanıtı her durumda aynıdır; başvurunun varlığı buradan anlaşılmaz. */
export async function sendApplicationLink(db: Database, input: { eventId: string; email: string }, appUrl: string) {
  const email = normalizeEmail(input.email);
  await db.transaction(async (tx) => {
    const [row] = await tx.select({ id: applications.id, fullName: applications.fullName, eventName: events.name }).from(applications)
      .innerJoin(events, eq(events.id, applications.eventId)).where(and(eq(applications.eventId, input.eventId), sql`lower(${applications.email}) = ${email}`));
    if (!row) return;
    const link = await createAccessLink(tx, row.id, appUrl);
    await queueTemplateEmail(tx, {
      key: "application_link", eventId: input.eventId, recipient: email, idempotencyKey: `application_link:${link.tokenId}`,
      variables: { ad: row.fullName, etkinlik: row.eventName, baglanti: link.url },
    });
  });
}
export const registerLinkRequest = (db: Database, email: string, ip: string | null) =>
  registerAttempt(db, { kind: "application_link", email: normalizeEmail(email), ip });

/** Başvuru sahibinin gördüğü hal. İç değerlendirme, puan ve notlar seçilmez. */
export async function getOwnApplication(db: Database, token: string) {
  const [access] = await db.select({ id: oneTimeTokens.applicationId }).from(oneTimeTokens).where(usableAccess(token));
  if (!access?.id) return null;
  const [row] = await db.select({
    application: applications, facultyName: faculties.name, departmentName: departments.name, transcriptName: files.originalName,
    event: { id: events.id, name: events.name, slug: events.slug, status: events.status }, announcedAt: eventSettings.selectionAnnouncedAt,
  }).from(applications).innerJoin(events, eq(events.id, applications.eventId)).innerJoin(departments, eq(departments.id, applications.departmentId))
    .innerJoin(faculties, eq(faculties.id, departments.facultyId)).leftJoin(files, eq(files.id, applications.transcriptFileId))
    .leftJoin(eventSettings, eq(eventSettings.eventId, events.id)).where(eq(applications.id, access.id));
  if (!row?.application.emailVerifiedAt) return null;
  const [fields, answers, phases, [invitation], [decision]] = await Promise.all([
    listFormFields(db, row.event.id, { onlyVisible: true }),
    db.select({ formFieldId: applicationAnswers.formFieldId, value: applicationAnswers.value }).from(applicationAnswers).where(eq(applicationAnswers.applicationId, access.id)),
    db.select().from(eventPhases).where(and(eq(eventPhases.eventId, row.event.id), eq(eventPhases.type, "application"))),
    db.select({ status: invitations.status, expiresAt: invitations.expiresAt }).from(invitations)
      .where(eq(invitations.applicationId, access.id)).orderBy(sql`${invitations.createdAt} desc`).limit(1),
    db.select({ rank: selectionDecisions.rank }).from(selectionDecisions)
      .where(and(eq(selectionDecisions.applicationId, access.id), sql`${selectionDecisions.supersededAt} is null`)),
  ]);
  const isOpen = row.event.status === "published" && isPhaseOpen(phases, "application", new Date());
  const { application } = row;
  // Sonuç duyurulmadan önce adaya yalnızca "değerlendiriliyor" görünür.
  const status = row.announcedAt || application.status === "withdrawn" ? application.status : isOpen ? "submitted" : "under_review";
  return {
    ...row, application: { ...application, status, studentVerifiedBy: null }, fields, answers, isOpen, closesAt: phases[0]?.endsAt ?? null,
    invitation: row.announcedAt ? invitation ?? null : null, waitlistRank: row.announcedAt && status === "waitlisted" ? decision?.rank ?? null : null,
  };
}
export type OwnApplication = NonNullable<Awaited<ReturnType<typeof getOwnApplication>>>;

/** Başvuru süresi içinde güncelleme (03.22). E-posta ve öğrenci numarası değişmez. */
export async function updateApplication(
  db: Database, token: string, input: { transcriptToken?: string; details: ApplicantDetails; answers: Answers }, storage: FileStorage = getStorage(),
) {
  const own = await getOwnApplication(db, token);
  if (!own) throw new AppError("INVALID_TOKEN", "Bağlantının süresi dolmuş. Yeni bağlantı iste.");
  const oldKeys = await db.transaction(async (tx) => {
    const eventId = own.event.id;
    await lockEditableEvent(tx, eventId);
    await assertApplicationOpen(tx, eventId);
    const [current] = await tx.select().from(applications).where(eq(applications.id, own.application.id)).for("update");
    if (!["submitted", "under_review", "withdrawn"].includes(current.status)) throw new AppError("CONFLICT", "Seçim yapıldığı için başvuru artık değiştirilemez.");
    const { columns, answers } = parseAnswers(await listFormFields(tx, eventId, { onlyVisible: true }), input.answers);
    await assertDepartment(tx, input.details.departmentId);
    const transcript = input.transcriptToken
      ? await claimUpload(tx, null, { token: input.transcriptToken, purpose: "transcript", eventId }) : null;
    await tx.update(applications).set({
      ...input.details, ...columns, updatedAt: sql`now()`, status: "submitted",
      // Yeni transkript yeniden onay ister.
      ...(transcript && { transcriptFileId: transcript.id, studentVerifiedAt: null, studentVerifiedBy: null }),
    }).where(eq(applications.id, current.id));
    await saveAnswers(tx, eventId, current.id, answers);
    await writeAudit(tx, { eventId, action: "application.updated", targetTable: "applications", targetId: current.id, changes: { transcriptReplaced: Boolean(transcript) } });
    return transcript ? removeFile(tx, current.transcriptFileId) : [];
  });
  await Promise.all(oldKeys.map((key) => storage.remove(key)));
}

export async function withdrawApplication(db: Database, token: string) {
  const own = await getOwnApplication(db, token);
  if (!own) throw new AppError("INVALID_TOKEN", "Bağlantının süresi dolmuş. Yeni bağlantı iste.");
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, own.event.id);
    const [row] = await tx.update(applications).set({ status: "withdrawn", updatedAt: sql`now()` })
      .where(and(eq(applications.id, own.application.id), ne(applications.status, "withdrawn"), ne(applications.status, "selected"))).returning();
    if (!row) throw new AppError("CONFLICT", "Bu başvuru geri çekilemez. Davet geldiyse panelinden reddedebilirsin.");
    await writeAudit(tx, { eventId: row.eventId, action: "application.withdrawn", targetTable: "applications", targetId: row.id });
  });
}

/** Kapanıştan önceki hatırlatma (14.8). */
export async function remindUnverifiedApplicants(db: Database, eventId: string) {
  await db.transaction(async (tx) => {
    const [row] = await tx.select({ name: events.name, status: events.status, endsAt: eventPhases.endsAt }).from(events)
      .innerJoin(eventPhases, and(eq(eventPhases.eventId, events.id), eq(eventPhases.type, "application"))).where(eq(events.id, eventId));
    if (!row || row.status !== "published" || row.endsAt <= new Date()) return;
    const waiting = await tx.select({ id: applications.id, email: applications.email, fullName: applications.fullName }).from(applications)
      .where(and(eq(applications.eventId, eventId), sql`${applications.emailVerifiedAt} is null`));
    for (const a of waiting) {
      await queueTemplateEmail(tx, {
        key: "application_reminder", eventId, recipient: a.email, idempotencyKey: `application_reminder:${a.id}`,
        variables: { ad: a.fullName, etkinlik: row.name, son_tarih: formatDateTime(row.endsAt) },
      });
    }
  });
}
