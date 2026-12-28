import { sql } from "drizzle-orm";
import {
  check, foreignKey, index, integer, pgEnum, pgTable, smallint, text, unique, uuid,
} from "drizzle-orm/pg-core";
import { createdAt, id, money, timestamptz } from "./_shared";
import { users } from "./accounts";
import { participants } from "./applications";
import { events } from "./events";
import { files } from "./files";

export const trainingStaffRole = pgEnum("training_staff_role", ["instructor", "assistant_instructor"]);
export const trainingMaterialType = pgEnum("training_material_type", ["presentation", "document", "video", "link", "other", "note", "source_code"]);
/** Varsayım (d): ücretin birimi. Hesap yalnızca modules/payroll içindedir. */
export const payUnit = pgEnum("pay_unit", ["hour", "session"]);
export const earningStatus = pgEnum("earning_status", ["pending", "approved", "paid"]);

export const trainings = pgTable("trainings", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  title: text("title").notNull(),
  description: text("description"),
  createdAt: createdAt(),
}, (t) => [
  unique("trainings_id_event_unique").on(t.id, t.eventId),
  index("trainings_event_id_idx").on(t.eventId),
]);

export const trainingSessions = pgTable("training_sessions", {
  id: id(),
  eventId: uuid("event_id").notNull(),
  trainingId: uuid("training_id").notNull(),
  startsAt: timestamptz("starts_at").notNull(),
  plannedMinutes: integer("planned_minutes").notNull(),
  location: text("location"),
  /** Yoklaması veya süre kaydı olan oturum silinmez, iptal edilir. */
  cancelledAt: timestamptz("cancelled_at"),
  createdAt: createdAt(),
}, (t) => [
  unique("training_sessions_id_event_unique").on(t.id, t.eventId),
  foreignKey({
    name: "training_sessions_training_event_fk",
    columns: [t.trainingId, t.eventId], foreignColumns: [trainings.id, trainings.eventId],
  }),
  check("training_sessions_planned_minutes_positive", sql`${t.plannedMinutes} > 0`),
  index("training_sessions_training_id_idx").on(t.trainingId),
  index("training_sessions_event_starts_at_idx").on(t.eventId, t.startsAt),
]);

export const trainingStaff = pgTable("training_staff", {
  id: id(),
  trainingId: uuid("training_id").notNull().references(() => trainings.id),
  userId: uuid("user_id").notNull().references(() => users.id),
  role: trainingStaffRole("role").notNull(),
  createdAt: createdAt(),
}, (t) => [
  unique("training_staff_training_user_unique").on(t.trainingId, t.userId),
  index("training_staff_user_id_idx").on(t.userId),
]);

export const trainingMaterials = pgTable("training_materials", {
  id: id(),
  trainingId: uuid("training_id").notNull().references(() => trainings.id),
  type: trainingMaterialType("type").notNull(),
  title: text("title").notNull(),
  fileId: uuid("file_id").references(() => files.id),
  url: text("url"),
  /** Dosya yerine doğrudan yazılan not. */
  body: text("body"),
  createdAt: createdAt(),
}, (t) => [
  check("training_materials_one_source", sql`num_nonnulls(${t.fileId}, ${t.url}, ${t.body}) = 1`),
  index("training_materials_training_id_idx").on(t.trainingId),
  index("training_materials_file_id_idx").on(t.fileId),
]);

export const trainingQuestions = pgTable("training_questions", {
  id: id(),
  trainingId: uuid("training_id").notNull().references(() => trainings.id),
  participantId: uuid("participant_id").notNull().references(() => participants.id),
  body: text("body").notNull(),
  createdAt: createdAt(),
}, (t) => [
  index("training_questions_training_id_idx").on(t.trainingId),
  index("training_questions_participant_id_idx").on(t.participantId),
]);

export const trainingAnswers = pgTable("training_answers", {
  id: id(),
  questionId: uuid("question_id").notNull().references(() => trainingQuestions.id),
  authorId: uuid("author_id").notNull().references(() => users.id),
  body: text("body").notNull(),
  createdAt: createdAt(),
}, (t) => [
  index("training_answers_question_id_idx").on(t.questionId),
  index("training_answers_author_id_idx").on(t.authorId),
]);

export const trainingFeedback = pgTable("training_feedback", {
  id: id(),
  trainingId: uuid("training_id").notNull().references(() => trainings.id),
  participantId: uuid("participant_id").notNull().references(() => participants.id),
  rating: smallint("rating").notNull(),
  comment: text("comment"),
  createdAt: createdAt(),
}, (t) => [
  unique("training_feedback_training_participant_unique").on(t.trainingId, t.participantId),
  check("training_feedback_rating_range", sql`${t.rating} between 1 and 5`),
  index("training_feedback_participant_id_idx").on(t.participantId),
]);

export const payRates = pgTable("pay_rates", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  userId: uuid("user_id").notNull().references(() => users.id),
  role: trainingStaffRole("role").notNull(),
  /** Boşsa kişinin o etkinlikteki genel tarifesidir. */
  trainingId: uuid("training_id"),
  unit: payUnit("unit").notNull().default("hour"),
  unitRate: money("unit_rate").notNull(),
  validFrom: timestamptz("valid_from").notNull(),
  createdAt: createdAt(),
}, (t) => [
  unique("pay_rates_scope_valid_from_unique")
    .on(t.eventId, t.userId, t.role, t.trainingId, t.validFrom).nullsNotDistinct(),
  foreignKey({
    name: "pay_rates_training_event_fk",
    columns: [t.trainingId, t.eventId], foreignColumns: [trainings.id, trainings.eventId],
  }),
  check("pay_rates_unit_rate_not_negative", sql`${t.unitRate} >= 0`),
  index("pay_rates_user_id_idx").on(t.userId),
  index("pay_rates_training_id_idx").on(t.trainingId),
]);

export const workLogs = pgTable("work_logs", {
  id: id(),
  sessionId: uuid("session_id").notNull().references(() => trainingSessions.id),
  userId: uuid("user_id").notNull().references(() => users.id),
  plannedMinutes: integer("planned_minutes").notNull(),
  actualMinutes: integer("actual_minutes"),
  approvedBy: uuid("approved_by").references(() => users.id),
  approvedAt: timestamptz("approved_at"),
  createdAt: createdAt(),
}, (t) => [
  unique("work_logs_session_user_unique").on(t.sessionId, t.userId),
  check("work_logs_minutes_valid", sql`${t.plannedMinutes} > 0 and ${t.actualMinutes} >= 0`),
  check(
    "work_logs_approval_complete",
    sql`(${t.approvedBy} is null) = (${t.approvedAt} is null) and (${t.approvedAt} is null or ${t.actualMinutes} is not null)`,
  ),
  index("work_logs_user_id_idx").on(t.userId),
  index("work_logs_approved_by_idx").on(t.approvedBy),
]);

export const earnings = pgTable("earnings", {
  id: id(),
  workLogId: uuid("work_log_id").notNull().unique().references(() => workLogs.id),
  approvedMinutes: integer("approved_minutes").notNull(),
  /** Onay anındaki tarife kopyalanır; tarife değişse de hakediş değişmez (07.12). */
  unit: payUnit("unit").notNull(),
  unitRate: money("unit_rate").notNull(),
  amount: money("amount").notNull(),
  status: earningStatus("status").notNull().default("pending"),
  paidAt: timestamptz("paid_at"),
  note: text("note"),
  createdAt: createdAt(),
}, (t) => [
  check("earnings_values_not_negative", sql`${t.approvedMinutes} >= 0 and ${t.unitRate} >= 0 and ${t.amount} >= 0`),
  check("earnings_paid_at_matches_status", sql`(${t.status} = 'paid') = (${t.paidAt} is not null)`),
  index("earnings_status_idx").on(t.status),
]);

/** Yalnızca eklenir; UPDATE ve DELETE tetikleyiciyle engellenir. */
export const earningAdjustments = pgTable("earning_adjustments", {
  id: id(),
  earningId: uuid("earning_id").notNull().references(() => earnings.id),
  minutesDelta: integer("minutes_delta").notNull(),
  amountDelta: money("amount_delta").notNull(),
  reason: text("reason").notNull(),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: createdAt(),
}, (t) => [
  check("earning_adjustments_reason_not_blank", sql`length(btrim(${t.reason})) > 0`),
  index("earning_adjustments_earning_id_idx").on(t.earningId),
  index("earning_adjustments_created_by_idx").on(t.createdBy),
]);
