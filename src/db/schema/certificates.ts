import { sql } from "drizzle-orm";
import { check, index, jsonb, pgEnum, pgTable, text, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { createdAt, id, timestamptz } from "./_shared";
import { users } from "./accounts";
import { events } from "./events";

export const certificateType = pgEnum("certificate_type", [
  "participation", "training_completion", "award", "instructor", "jury", "volunteer", "assistant_instructor",
]);

/** Belgenin düzeni. Metinde {ad}, {etkinlik}, {yil} ve {detay} kullanılabilir. */
export type CertificateDesign = { title: string; body: string; signerName: string; signerTitle: string };
/** Boş koşul aranmaz; `autoIssue` etkinlik bitince belgeyi kendiliğinden düzenler. */
export type CertificateConditions = { requiresAttendance?: boolean; requiresSubmission?: boolean; autoIssue?: boolean };
/** Belge düzenlendiği andaki metin; ad veya şablon sonradan değişse de belge değişmez. */
export type CertificateContent = CertificateDesign & { fullName: string; eventName: string; accent: string; logoFileId: string | null; issuedOn: string };

export const certificateTemplates = pgTable("certificate_templates", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  type: certificateType("type").notNull(),
  design: jsonb("design").$type<CertificateDesign>().notNull(),
  conditions: jsonb("conditions").$type<CertificateConditions>().notNull().default({}),
  createdAt: createdAt(),
}, (t) => [unique("certificate_templates_event_type_unique").on(t.eventId, t.type)]);

export const certificates = pgTable("certificates", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  userId: uuid("user_id").notNull().references(() => users.id),
  type: certificateType("type").notNull(),
  /** Aynı türden birden çok belgeyi ayırır; ödülde ödülün adı ve sırası, diğerlerinde boş. */
  subjectKey: text("subject_key").notNull().default(""),
  content: jsonb("content").$type<CertificateContent>().notNull(),
  certificateNo: text("certificate_no").notNull().unique(),
  verificationCode: text("verification_code").notNull().unique(),
  revokedAt: timestamptz("revoked_at"),
  revokeReason: text("revoke_reason"),
  createdAt: createdAt(),
}, (t) => [
  check(
    "certificates_revocation_complete",
    sql`(${t.revokedAt} is null) = (${t.revokeReason} is null)`,
  ),
  index("certificates_event_id_idx").on(t.eventId),
  index("certificates_user_id_idx").on(t.userId),
  uniqueIndex("certificates_one_valid_per_subject").on(t.eventId, t.userId, t.type, t.subjectKey).where(sql`${t.revokedAt} is null`),
]);
