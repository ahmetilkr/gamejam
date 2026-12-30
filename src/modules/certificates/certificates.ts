import { randomBytes, randomInt } from "node:crypto";
import { and, asc, desc, eq, or, sql } from "drizzle-orm";
import type { Database, Transaction } from "@/db/client";
import {
  certificates, certificateTemplates, certificateType, eventPhases, events, eventSettings, eventThemes, type CertificateConditions, type CertificateDesign,
} from "@/db/schema";
import { AppError } from "@/lib/errors";
import { istanbulDay } from "@/lib/istanbul-time";
import { calculateAttendance } from "../attendance/attendance";
import { writeAudit } from "../audit/audit-log";
import { authorize, can, type Actor } from "../auth/authorization";
import { lockEditableEvent } from "../events/event-guard";
import { DEFAULT_CERTIFICATE_ACCENT } from "../events/theme-options";
import { enqueueJob } from "../jobs/queue";
import { notifyUsers } from "../notifications/notify";

export type CertificateType = Exclude<(typeof certificateType.enumValues)[number], "volunteer">;
/** Belge türleri, kime verildikleri ve ilk metinleri. */
export const CERTIFICATE_TYPES: Record<CertificateType, { label: string; rule: string; design: Pick<CertificateDesign, "title" | "body"> }> = {
  participation: { label: "Katılım belgesi", rule: "Etkinlikten ayrılmamış katılımcılar", design: { title: "Katılım Belgesi", body: "{etkinlik} kapsamında game jam'e katılmıştır." } },
  training_completion: { label: "Eğitim belgesi", rule: "Devam koşulunu sağlayan katılımcılar", design: { title: "Eğitim Tamamlama Belgesi", body: "{etkinlik} eğitim kampını tamamlamıştır." } },
  award: { label: "Ödül belgesi", rule: "Sonuçlar açıklandıktan sonra ödül alan takımların üyeleri", design: { title: "Başarı Belgesi", body: "{etkinlik} kapsamında {detay} ödülünü almıştır." } },
  instructor: { label: "Eğitmen belgesi", rule: "En az bir oturumu gerçekleşen eğitmenler", design: { title: "Teşekkür Belgesi", body: "{etkinlik} kapsamında eğitmen olarak görev almıştır." } },
  assistant_instructor: { label: "Yardımcı eğitmen belgesi", rule: "En az bir oturumu gerçekleşen yardımcı eğitmenler", design: { title: "Teşekkür Belgesi", body: "{etkinlik} kapsamında yardımcı eğitmen olarak görev almıştır." } },
  jury: { label: "Jüri belgesi", rule: "En az bir değerlendirme gönderen jüri üyeleri", design: { title: "Teşekkür Belgesi", body: "{etkinlik} kapsamında jüri üyesi olarak görev almıştır." } },
};
export const CERTIFICATE_TYPE_KEYS = Object.keys(CERTIFICATE_TYPES) as CertificateType[];
const isKnownType = (type: string): type is CertificateType => type in CERTIFICATE_TYPES;

/** Etkinliğin bitişi: girilmiş aşamaların en geç bitişi. */
async function eventEnd(db: Database | Transaction, eventId: string) {
  const [row] = await db.select({ at: sql<string | null>`max(${eventPhases.endsAt})` }).from(eventPhases).where(eq(eventPhases.eventId, eventId));
  return row?.at ? new Date(row.at) : null;
}
/** Kendiliğinden düzenleme işi. Tarih değişirse yenisi eklenir; eskisi erken çalışırsa bir şey yapmaz (16.8). */
export async function scheduleCertificates(tx: Transaction, eventId: string) {
  const at = await eventEnd(tx, eventId);
  if (at) await enqueueJob(tx, "certificates.issue", { eventId }, { runAt: at, key: `certificates.issue:${eventId}:${+at}` });
}

export async function saveCertificateTemplate(db: Database, actor: Actor, eventId: string, type: CertificateType, input: { design: CertificateDesign; conditions: CertificateConditions }) {
  authorize(actor, "event.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    await tx.insert(certificateTemplates).values({ eventId, type, ...input }).onConflictDoUpdate({ target: [certificateTemplates.eventId, certificateTemplates.type], set: input });
    if (input.conditions.autoIssue) await scheduleCertificates(tx, eventId);
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "certificate_template.saved", targetTable: "certificate_templates", changes: { type, conditions: JSON.stringify(input.conditions) } });
  });
}

type Recipient = { userId: string; fullName: string; subjectKey: string; detail: string };
/** Belge almaya hak kazananlar. */
async function findEligible(db: Database | Transaction, eventId: string, type: CertificateType, conditions: CertificateConditions): Promise<Recipient[]> {
  const plain = async (query: ReturnType<typeof sql>) => (await db.execute<{ userId: string; fullName: string; subjectKey?: string; detail?: string }>(query)).rows.map((r) => ({ subjectKey: "", detail: "", ...r }));
  if (type === "award") {
    return plain(sql`select u.id as "userId", u.full_name as "fullName", c.name || ':' || a.rank as "subjectKey", c.name || case when a.rank > 1 then ' (' || a.rank || '.)' else '' end as detail
      from awards a join award_categories c on c.id = a.category_id join games g on g.id = a.game_id join team_members m on m.team_id = g.team_id and m.left_at is null
      join participants p on p.id = m.participant_id and p.status = 'active' join users u on u.id = p.user_id join event_settings s on s.event_id = a.event_id
      where a.event_id = ${eventId} and s.results_announced_at <= now()`);
  }
  if (type === "jury") return plain(sql`select distinct u.id as "userId", u.full_name as "fullName" from jury_evaluations e join users u on u.id = e.juror_id where e.event_id = ${eventId} and e.status = 'submitted'`);
  if (type === "instructor" || type === "assistant_instructor") {
    return plain(sql`select distinct u.id as "userId", u.full_name as "fullName" from training_staff f join trainings t on t.id = f.training_id join training_sessions s on s.training_id = t.id
      join users u on u.id = f.user_id where t.event_id = ${eventId} and f.role = ${type} and s.cancelled_at is null and s.starts_at + make_interval(mins => s.planned_minutes) <= now()`);
  }
  let people = (await calculateAttendance(db, eventId)).filter((r) => r.isActive);
  if (type === "training_completion" || conditions.requiresAttendance) people = people.filter((r) => r.rate !== null && r.meetsRequirement);
  if (conditions.requiresSubmission) {
    const { rows } = await db.execute<{ id: string }>(sql`select m.participant_id as id from team_members m join games g on g.team_id = m.team_id where g.event_id = ${eventId} and m.left_at is null and g.status <> 'draft'`);
    people = people.filter((p) => rows.some((r) => r.id === p.participantId));
  }
  return people.map((p) => ({ userId: p.userId, fullName: p.fullName, subjectKey: "", detail: "" }));
}

// Birbirine benzeyen 0/O ve 1/I harfleri yoktur; numara elle yazılabilir.
const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const createNumber = (year: number) => `GJ${year}-${Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("")}`;

type Template = typeof certificateTemplates.$inferSelect;
const buildContent = (template: Template, event: typeof events.$inferSelect, theme: typeof eventThemes.$inferSelect | undefined, r: Recipient) => ({
  ...template.design, fullName: r.fullName, eventName: event.name, accent: theme?.colors.accent ?? DEFAULT_CERTIFICATE_ACCENT, logoFileId: theme?.logoFileId ?? null, issuedOn: istanbulDay(new Date()),
  body: template.design.body.replaceAll("{ad}", r.fullName).replaceAll("{etkinlik}", event.name).replaceAll("{yil}", String(event.year)).replaceAll("{detay}", r.detail),
});
async function insertCertificates(tx: Transaction, eventId: string, template: Template, recipients: Recipient[]) {
  if (!recipients.length) return [];
  const [event] = await tx.select().from(events).where(eq(events.id, eventId));
  const [theme] = await tx.select().from(eventThemes).where(eq(eventThemes.eventId, eventId));
  const issued = await tx.insert(certificates).values(recipients.map((r) => ({
    eventId, userId: r.userId, type: template.type, subjectKey: r.subjectKey, certificateNo: createNumber(event.year), verificationCode: randomBytes(16).toString("base64url"),
    content: buildContent(template, event, theme, r),
  }))).onConflictDoNothing().returning();
  for (const c of issued) await notifyUsers(tx, [c.userId], { type: "certificate", eventId, title: `${CERTIFICATE_TYPES[template.type as CertificateType].label} hazır`, body: event.name, href: "/belgelerim", key: `certificate:${c.id}` });
  return issued;
}

/** Belgesi olmayan hak sahiplerine düzenler. İptal edilmiş belgesi olana kendiliğinden yenisi verilmez. */
async function issueMissing(tx: Transaction, eventId: string, template: Template) {
  const type = template.type as CertificateType;
  const existing = await tx.select({ userId: certificates.userId, subjectKey: certificates.subjectKey }).from(certificates).where(and(eq(certificates.eventId, eventId), eq(certificates.type, type)));
  const eligible = await findEligible(tx, eventId, type, template.conditions);
  return insertCertificates(tx, eventId, template, eligible.filter((r) => !existing.some((e) => e.userId === r.userId && e.subjectKey === r.subjectKey)));
}
async function requireTemplate(tx: Transaction, eventId: string, type: CertificateType) {
  const [template] = await tx.select().from(certificateTemplates).where(and(eq(certificateTemplates.eventId, eventId), eq(certificateTemplates.type, type))).for("update");
  if (!template) throw new AppError("CONFLICT", "Önce belge metnini kaydet.");
  return template;
}

export async function issueCertificates(db: Database, actor: Actor, eventId: string, type: CertificateType) {
  authorize(actor, "event.manage", { eventId });
  return db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const issued = await issueMissing(tx, eventId, await requireTemplate(tx, eventId, type));
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "certificates.issued", targetTable: "certificates", changes: { type, count: issued.length } });
    return issued.length;
  });
}

/** Zamanlanmış iş: etkinlik bitince, ödülde ise sonuçlar açıklanınca. */
export async function issueAutomatically(db: Database, eventId: string) {
  await db.transaction(async (tx) => {
    const [event] = await tx.select().from(events).where(eq(events.id, eventId)).for("share");
    if (event?.status !== "published") return;
    const end = await eventEnd(tx, eventId);
    const templates = await tx.select().from(certificateTemplates).where(eq(certificateTemplates.eventId, eventId)).for("update");
    for (const template of templates) {
      if (!template.conditions.autoIssue || !isKnownType(template.type) || (template.type !== "award" && (!end || end > new Date()))) continue;
      const issued = await issueMissing(tx, eventId, template);
      if (issued.length) await writeAudit(tx, { eventId, action: "certificates.issued", targetTable: "certificates", changes: { type: template.type, count: issued.length, automatic: true } });
    }
  });
}

async function lockCertificate(tx: Transaction, actor: Actor, certificateId: string) {
  const [certificate] = await tx.select().from(certificates).where(eq(certificates.id, certificateId)).for("update");
  if (!certificate || !can(actor, "event.manage", { eventId: certificate.eventId })) throw new AppError("NOT_FOUND", "Belge bulunamadı.");
  return certificate;
}
/** İptal anında geçerlidir; doğrulama sayfası ve PDF aynı kaydı okur (26.22). Arşivlenmiş etkinlikte de yapılabilir. */
export async function revokeCertificate(db: Database, actor: Actor, certificateId: string, reason: string) {
  await db.transaction(async (tx) => {
    const certificate = await lockCertificate(tx, actor, certificateId);
    if (certificate.revokedAt) throw new AppError("CONFLICT", "Belge zaten iptal edilmiş.");
    await tx.update(certificates).set({ revokedAt: sql`now()`, revokeReason: reason }).where(eq(certificates.id, certificateId));
    await writeAudit(tx, { actorId: actor.userId, eventId: certificate.eventId, action: "certificate.revoked", targetTable: "certificates", targetId: certificateId, changes: { reason } });
    await notifyUsers(tx, [certificate.userId], { type: "certificate", eventId: certificate.eventId, title: "Bir belgen iptal edildi", body: `${certificate.certificateNo}: ${reason}`, href: "/belgelerim", key: `certificate.revoked:${certificateId}` });
  });
}
/** İptal edilen belgenin yerine güncel ad ve metinle yenisini düzenler. */
export async function replaceCertificate(db: Database, actor: Actor, certificateId: string) {
  await db.transaction(async (tx) => {
    const old = await lockCertificate(tx, actor, certificateId);
    await lockEditableEvent(tx, old.eventId);
    if (!old.revokedAt) throw new AppError("CONFLICT", "Önce eski belgeyi iptal et.");
    const template = await requireTemplate(tx, old.eventId, old.type as CertificateType);
    const recipient = (await findEligible(tx, old.eventId, old.type as CertificateType, template.conditions)).find((r) => r.userId === old.userId && r.subjectKey === old.subjectKey);
    if (!recipient) throw new AppError("CONFLICT", "Kişi belge koşulunu artık sağlamıyor.");
    const [issued] = await insertCertificates(tx, old.eventId, template, [recipient]);
    if (!issued) throw new AppError("CONFLICT", "Yerine geçerli bir belge zaten var.");
    await writeAudit(tx, { actorId: actor.userId, eventId: old.eventId, action: "certificate.replaced", targetTable: "certificates", targetId: issued.id, changes: { replaces: old.certificateNo } });
  });
}

export async function getCertificateManagement(db: Database, actor: Actor, eventId: string) {
  authorize(actor, "event.manage", { eventId });
  const [templates, issued, [settings]] = await Promise.all([
    db.select().from(certificateTemplates).where(eq(certificateTemplates.eventId, eventId)),
    db.select().from(certificates).where(eq(certificates.eventId, eventId)).orderBy(asc(certificates.type), desc(certificates.createdAt)),
    db.select({ threshold: eventSettings.attendanceThresholdPercent }).from(eventSettings).where(eq(eventSettings.eventId, eventId)),
  ]);
  return { templates, issued, threshold: settings?.threshold ?? 0 };
}

/** Kaydedilmeyen örnek belge. */
export async function getSampleCertificate(db: Database, actor: Actor, eventId: string, type: string) {
  authorize(actor, "event.manage", { eventId });
  if (!isKnownType(type)) return null;
  const [row] = await db.select({ template: certificateTemplates, event: events, theme: eventThemes }).from(certificateTemplates).innerJoin(events, eq(events.id, certificateTemplates.eventId)).leftJoin(eventThemes, eq(eventThemes.eventId, events.id))
    .where(and(eq(certificateTemplates.eventId, eventId), eq(certificateTemplates.type, type)));
  return row ? { certificateNo: "ÖRNEK", verificationCode: "ornek", content: buildContent(row.template, row.event, row.theme ?? undefined, { userId: "", fullName: "Örnek Katılımcı", subjectKey: "", detail: "En iyi oyun" }) } : null;
}

export const listOwnCertificates = (db: Database, actor: Actor) => db.select().from(certificates).where(eq(certificates.userId, actor.userId)).orderBy(desc(certificates.createdAt));

/** Belge numarası veya QR kodundaki gizli kodla doğrulama. E-posta, öğrenci numarası gibi bilgi dönmez. */
export async function verifyCertificate(db: Database, input: string) {
  const value = input.trim();
  const [row] = await db.select({ certificateNo: certificates.certificateNo, type: certificates.type, content: certificates.content, revokedAt: certificates.revokedAt }).from(certificates)
    .where(or(eq(certificates.verificationCode, value), eq(certificates.certificateNo, value.toUpperCase())));
  if (!row) return null;
  const { fullName, eventName, title, body, issuedOn } = row.content;
  return { certificateNo: row.certificateNo, isValid: row.revokedAt === null, revokedAt: row.revokedAt, fullName, eventName, title, body, issuedOn };
}

/** PDF'i belgenin sahibi ve organizatör indirir; iptal edilen belge indirilemez. */
export async function findDownloadable(db: Database, actor: Actor, certificateId: string) {
  const [certificate] = await db.select().from(certificates).where(eq(certificates.id, certificateId));
  if (!certificate || certificate.revokedAt || !(certificate.userId === actor.userId || can(actor, "event.manage", { eventId: certificate.eventId }))) return null;
  return certificate;
}
