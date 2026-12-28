import { sql } from "drizzle-orm";
import {
  boolean, check, foreignKey, index, integer, jsonb, numeric, pgEnum, pgTable, smallint, text, unique, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";
import { createdAt, id, score, timestamptz } from "./_shared";
import { users } from "./accounts";
import { events, participantCategory } from "./events";
import { files } from "./files";

export const formFieldType = pgEnum("form_field_type", [
  "short_text", "long_text", "number", "date", "url", "single_choice", "multiple_choice", "checkbox", "file",
]);
export const applicationStatus = pgEnum("application_status", [
  "submitted", "under_review", "selected", "waitlisted", "rejected", "withdrawn",
]);
export const snapshotStatus = pgEnum("snapshot_status", ["ok", "failed"]);
export const selectionOutcome = pgEnum("selection_outcome", ["selected", "waitlisted", "rejected"]);
export const invitationStatus = pgEnum("invitation_status", [
  "pending", "accepted", "declined", "expired", "cancelled",
]);
export const participantStatus = pgEnum("participant_status", ["active", "withdrawn", "removed"]);

export const faculties = pgTable("faculties", {
  id: id(),
  name: text("name").notNull().unique(),
  createdAt: createdAt(),
});

export const departments = pgTable("departments", {
  id: id(),
  facultyId: uuid("faculty_id").notNull().references(() => faculties.id),
  name: text("name").notNull(),
  createdAt: createdAt(),
}, (t) => [unique("departments_faculty_name_unique").on(t.facultyId, t.name)]);

export const formFields = pgTable("form_fields", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  key: text("key").notNull(),
  label: text("label").notNull(),
  type: formFieldType("type").notNull(),
  isRequired: boolean("is_required").notNull().default(false),
  isVisible: boolean("is_visible").notNull().default(true),
  position: integer("position").notNull().default(0),
  options: jsonb("options").$type<string[]>().notNull().default([]),
  createdAt: createdAt(),
}, (t) => [
  unique("form_fields_event_key_unique").on(t.eventId, t.key),
  unique("form_fields_id_event_unique").on(t.id, t.eventId),
]);

export const applications = pgTable("applications", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  fullName: text("full_name").notNull(),
  studentNo: text("student_no").notNull(),
  phone: text("phone").notNull(),
  email: text("email").notNull(),
  departmentId: uuid("department_id").notNull().references(() => departments.id),
  gradeYear: smallint("grade_year").notNull(),
  gpa: numeric("gpa", { precision: 3, scale: 2 }),
  category: participantCategory("category").notNull(),
  transcriptFileId: uuid("transcript_file_id").references(() => files.id),
  githubUrl: text("github_url"),
  portfolioUrl: text("portfolio_url"),
  experience: text("experience"),
  tools: text("tools"),
  motivation: text("motivation"),
  emailVerifiedAt: timestamptz("email_verified_at"),
  studentVerifiedBy: uuid("student_verified_by").references(() => users.id),
  studentVerifiedAt: timestamptz("student_verified_at"),
  status: applicationStatus("status").notNull().default("submitted"),
  /** Aydınlatma metninin onaylandığı an. */
  privacyAcceptedAt: timestamptz("privacy_accepted_at"),
  updatedAt: timestamptz("updated_at").notNull().defaultNow(),
  createdAt: createdAt(),
}, (t) => [
  unique("applications_event_student_no_unique").on(t.eventId, t.studentNo),
  uniqueIndex("applications_event_email_lower_unique").on(t.eventId, sql`lower(${t.email})`),
  unique("applications_id_event_unique").on(t.id, t.eventId),
  check("applications_grade_year_range", sql`${t.gradeYear} between 0 and 8`),
  check("applications_gpa_range", sql`${t.gpa} between 0 and 4`),
  check(
    "applications_student_verification_complete",
    sql`(${t.studentVerifiedBy} is null) = (${t.studentVerifiedAt} is null)`,
  ),
  index("applications_event_status_idx").on(t.eventId, t.status),
  /** Önceki yıllardaki ret kayıtlarını bulmak için. */
  index("applications_student_no_idx").on(t.studentNo),
  index("applications_department_id_idx").on(t.departmentId),
  index("applications_transcript_file_id_idx").on(t.transcriptFileId),
  index("applications_student_verified_by_idx").on(t.studentVerifiedBy),
]);

export const applicationAnswers = pgTable("application_answers", {
  id: id(),
  eventId: uuid("event_id").notNull(),
  applicationId: uuid("application_id").notNull(),
  formFieldId: uuid("form_field_id").notNull(),
  value: jsonb("value").notNull(),
  createdAt: createdAt(),
}, (t) => [
  unique("application_answers_application_field_unique").on(t.applicationId, t.formFieldId),
  foreignKey({
    name: "application_answers_application_event_fk",
    columns: [t.applicationId, t.eventId], foreignColumns: [applications.id, applications.eventId],
  }),
  foreignKey({
    name: "application_answers_form_field_event_fk",
    columns: [t.formFieldId, t.eventId], foreignColumns: [formFields.id, formFields.eventId],
  }),
  index("application_answers_form_field_id_idx").on(t.formFieldId),
]);

export const githubSnapshots = pgTable("github_snapshots", {
  id: id(),
  applicationId: uuid("application_id").notNull().references(() => applications.id),
  data: jsonb("data"),
  fetchedAt: timestamptz("fetched_at").notNull(),
  status: snapshotStatus("status").notNull(),
  createdAt: createdAt(),
}, (t) => [
  check("github_snapshots_ok_has_data", sql`${t.status} <> 'ok' or ${t.data} is not null`),
  index("github_snapshots_application_fetched_idx").on(t.applicationId, t.fetchedAt),
]);

export const selectionCriteria = pgTable("selection_criteria", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  name: text("name").notNull(),
  minScore: score("min_score").notNull(),
  maxScore: score("max_score").notNull(),
  weight: score("weight").notNull(),
  createdAt: createdAt(),
}, (t) => [
  unique("selection_criteria_event_name_unique").on(t.eventId, t.name),
  unique("selection_criteria_id_event_unique").on(t.id, t.eventId),
  check("selection_criteria_score_range", sql`${t.maxScore} > ${t.minScore}`),
  check("selection_criteria_weight_range", sql`${t.weight} > 0 and ${t.weight} <= 100`),
]);

export const applicationReviews = pgTable("application_reviews", {
  id: id(),
  eventId: uuid("event_id").notNull(),
  applicationId: uuid("application_id").notNull(),
  reviewerId: uuid("reviewer_id").notNull().references(() => users.id),
  privateNote: text("private_note"),
  createdAt: createdAt(),
}, (t) => [
  unique("application_reviews_application_reviewer_unique").on(t.applicationId, t.reviewerId),
  unique("application_reviews_id_event_unique").on(t.id, t.eventId),
  foreignKey({
    name: "application_reviews_application_event_fk",
    columns: [t.applicationId, t.eventId], foreignColumns: [applications.id, applications.eventId],
  }),
  index("application_reviews_reviewer_id_idx").on(t.reviewerId),
]);

export const applicationScores = pgTable("application_scores", {
  id: id(),
  eventId: uuid("event_id").notNull(),
  reviewId: uuid("review_id").notNull(),
  criterionId: uuid("criterion_id").notNull(),
  score: score("score").notNull(),
  createdAt: createdAt(),
}, (t) => [
  unique("application_scores_review_criterion_unique").on(t.reviewId, t.criterionId),
  foreignKey({
    name: "application_scores_review_event_fk",
    columns: [t.reviewId, t.eventId], foreignColumns: [applicationReviews.id, applicationReviews.eventId],
  }),
  foreignKey({
    name: "application_scores_criterion_event_fk",
    columns: [t.criterionId, t.eventId], foreignColumns: [selectionCriteria.id, selectionCriteria.eventId],
  }),
  index("application_scores_criterion_id_idx").on(t.criterionId),
]);

export const selectionDecisions = pgTable("selection_decisions", {
  id: id(),
  applicationId: uuid("application_id").notNull().references(() => applications.id),
  outcome: selectionOutcome("outcome").notNull(),
  rank: integer("rank"),
  isManual: boolean("is_manual").notNull().default(false),
  reason: text("reason"),
  decidedBy: uuid("decided_by").notNull().references(() => users.id),
  /** Yeni karar gelince dolar; boş olan satır geçerli karardır. */
  supersededAt: timestamptz("superseded_at"),
  createdAt: createdAt(),
}, (t) => [
  uniqueIndex("selection_decisions_one_current").on(t.applicationId).where(sql`${t.supersededAt} is null`),
  check("selection_decisions_rank_positive", sql`${t.rank} > 0`),
  check(
    "selection_decisions_manual_needs_reason",
    sql`not ${t.isManual} or length(btrim(coalesce(${t.reason}, ''))) > 0`,
  ),
  index("selection_decisions_application_id_idx").on(t.applicationId),
  index("selection_decisions_decided_by_idx").on(t.decidedBy),
]);

export const invitations = pgTable("invitations", {
  id: id(),
  applicationId: uuid("application_id").notNull().references(() => applications.id),
  status: invitationStatus("status").notNull().default("pending"),
  /** Bu davet şu an kontenjandan yer tutuyor mu; ayar sonradan değişse de doğru yer boşalır. */
  holdsSeat: boolean("holds_seat").notNull().default(false),
  expiresAt: timestamptz("expires_at").notNull(),
  respondedAt: timestamptz("responded_at"),
  createdAt: createdAt(),
}, (t) => [
  uniqueIndex("invitations_one_pending_per_application").on(t.applicationId).where(sql`${t.status} = 'pending'`),
  check(
    "invitations_responded_at_matches_status",
    sql`${t.status} not in ('accepted', 'declined') or ${t.respondedAt} is not null`,
  ),
  check("invitations_closed_holds_no_seat", sql`not ${t.holdsSeat} or ${t.status} in ('pending', 'accepted')`),
  index("invitations_application_id_idx").on(t.applicationId),
  index("invitations_pending_expiry_idx").on(t.expiresAt).where(sql`${t.status} = 'pending'`),
]);

export const participants = pgTable("participants", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  userId: uuid("user_id").notNull().references(() => users.id),
  applicationId: uuid("application_id").unique(),
  category: participantCategory("category").notNull(),
  status: participantStatus("status").notNull().default("active"),
  leftAt: timestamptz("left_at"),
  createdAt: createdAt(),
}, (t) => [
  unique("participants_event_user_unique").on(t.eventId, t.userId),
  unique("participants_id_event_unique").on(t.id, t.eventId),
  foreignKey({
    name: "participants_application_event_fk",
    columns: [t.applicationId, t.eventId], foreignColumns: [applications.id, applications.eventId],
  }),
  check("participants_left_at_matches_status", sql`(${t.status} = 'active') = (${t.leftAt} is null)`),
  index("participants_user_id_idx").on(t.userId),
]);
