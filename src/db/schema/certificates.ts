import { sql } from "drizzle-orm";
import { check, index, jsonb, pgEnum, pgTable, text, unique, uuid } from "drizzle-orm/pg-core";
import { createdAt, id, timestamptz } from "./_shared";
import { users } from "./accounts";
import { events } from "./events";
import { files } from "./files";

export const certificateType = pgEnum("certificate_type", [
  "participation", "training_completion", "award", "instructor", "jury", "volunteer",
]);

export const certificateTemplates = pgTable("certificate_templates", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  type: certificateType("type").notNull(),
  design: jsonb("design").notNull(),
  conditions: jsonb("conditions").notNull().default({}),
  createdAt: createdAt(),
}, (t) => [unique("certificate_templates_event_type_unique").on(t.eventId, t.type)]);

export const certificates = pgTable("certificates", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  userId: uuid("user_id").notNull().references(() => users.id),
  type: certificateType("type").notNull(),
  certificateNo: text("certificate_no").notNull().unique(),
  verificationCode: text("verification_code").notNull().unique(),
  pdfFileId: uuid("pdf_file_id").references(() => files.id),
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
  index("certificates_pdf_file_id_idx").on(t.pdfFileId),
]);
