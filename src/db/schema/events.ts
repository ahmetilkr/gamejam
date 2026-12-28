import { sql } from "drizzle-orm";
import {
  type AnyPgColumn, boolean, check, index, integer, jsonb, pgEnum, pgTable, smallint, text, unique, uuid,
} from "drizzle-orm/pg-core";
import { createdAt, id, score, timestamptz } from "./_shared";
import { files } from "./files";

export type ThemeColors = { background: string; surface: string; text: string; accent: string };
export type HomeLayout = { hero: string; sections: { key: string; visible: boolean }[] };

export const eventStatus = pgEnum("event_status", ["draft", "published", "archived"]);
export const eventVisibility = pgEnum("event_visibility", ["public", "unlisted", "private"]);
export const eventPhaseType = pgEnum("event_phase_type", ["application", "training", "jam", "results"]);
export const participantCategory = pgEnum("participant_category", ["programmer", "designer"]);
/** Varsayım (b): kontenjanı dolduran an. */
export const quotaHeldOn = pgEnum("quota_held_on", ["invitation", "acceptance"]);
/** Varsayım (c): öğrenci durumunu neyin kanıtladığı. */
export const studentVerification = pgEnum("student_verification", ["organizer", "university_email"]);
export const selectionTieBreaker = pgEnum("selection_tie_breaker", ["earliest_application", "higher_gpa"]);

/** Eşit puanda bakılan ölçüt: en ağır kriterin ortalaması, halk oyu veya paylaşılan sıra. */
export const juryTieBreaker = pgEnum("jury_tie_breaker", ["criterion", "public_votes", "shared"]);

export const events = pgTable("events", {
  id: id(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  year: smallint("year").notNull(),
  description: text("description"),
  location: text("location"),
  contactEmail: text("contact_email"),
  contactPhone: text("contact_phone"),
  rules: text("rules"),
  status: eventStatus("status").notNull().default("draft"),
  visibility: eventVisibility("visibility").notNull().default("public"),
  copiedFromEventId: uuid("copied_from_event_id").references((): AnyPgColumn => events.id),
  createdAt: createdAt(),
}, (t) => [
  check("events_year_range", sql`${t.year} between 2000 and 2200`),
  index("events_year_idx").on(t.year),
  index("events_copied_from_event_id_idx").on(t.copiedFromEventId),
]);

export const eventPhases = pgTable("event_phases", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  type: eventPhaseType("type").notNull(),
  startsAt: timestamptz("starts_at").notNull(),
  endsAt: timestamptz("ends_at").notNull(),
  createdAt: createdAt(),
}, (t) => [
  unique("event_phases_event_type_unique").on(t.eventId, t.type),
  check("event_phases_ends_after_start", sql`${t.endsAt} > ${t.startsAt}`),
]);

export const eventSettings = pgTable("event_settings", {
  id: id(),
  eventId: uuid("event_id").notNull().unique().references(() => events.id),
  /** PDF bir değer vermediği için varsayılanı yok; etkinlik açılırken girilir. */
  attendanceThresholdPercent: smallint("attendance_threshold_percent").notNull(),
  /** Geç kalınan oturum devamın yüzde kaçı sayılır. */
  lateAttendancePercent: smallint("late_attendance_percent").notNull(),
  /** Başlangıçtan kaç dakika sonra gelen "geç" sayılır. */
  lateAfterMinutes: smallint("late_after_minutes").notNull().default(15),
  /** Yoklama QR kodunun geçerlilik süresi. */
  qrValidSeconds: smallint("qr_valid_seconds").notNull().default(90),
  teamCount: integer("team_count"),
  programmersPerTeam: integer("programmers_per_team"),
  designersPerTeam: integer("designers_per_team"),
  /** Sınıfa göre ek puan, ör. {"2": 5, "3": 5}. */
  gradeBonusPoints: jsonb("grade_bonus_points").$type<Record<string, number>>().notNull().default({}),
  previousRejectionBonusPoints: score("previous_rejection_bonus_points").notNull().default("0"),
  invitationResponseHours: integer("invitation_response_hours").notNull(),
  selectionTieBreaker: selectionTieBreaker("selection_tie_breaker").notNull().default("earliest_application"),
  /** Sonuçların açıklanma anı; gelecekteki bir tarih planlanan açıklamadır. */
  resultsAnnouncedAt: timestamptz("results_announced_at"),
  juryDueAt: timestamptz("jury_due_at"),
  juryTieBreaker: juryTieBreaker("jury_tie_breaker").notNull().default("criterion"),
  publicVoteStartsAt: timestamptz("public_vote_starts_at"),
  publicVoteEndsAt: timestamptz("public_vote_ends_at"),
  /** Dolana kadar başvuru sahibi seçim sonucunu göremez. */
  selectionAnnouncedAt: timestamptz("selection_announced_at"),
  quotaHeldOn: quotaHeldOn("quota_held_on").notNull().default("invitation"),
  studentVerification: studentVerification("student_verification").notNull().default("organizer"),
  /** `university_email` seçilirse kabul edilen alan adları. */
  studentEmailDomains: text("student_email_domains").array().notNull().default(sql`'{}'::text[]`),
  /** Varsayım (a): halk oylaması giriş ister. */
  publicVoteRequiresLogin: boolean("public_vote_requires_login").notNull().default(true),
  /** Açıksa katılımcı paylaşımı organizatör onaylayınca görünür. */
  mediaRequiresApproval: boolean("media_requires_approval").notNull().default(true),
  /** Etkinlik arşivlendikten kaç ay sonra başvurulardaki kişisel veriler silinir. */
  personalDataRetentionMonths: smallint("personal_data_retention_months").notNull().default(24),
  createdAt: createdAt(),
}, (t) => [
  check("event_settings_attendance_threshold_range", sql`${t.attendanceThresholdPercent} between 0 and 100`),
  check("event_settings_late_attendance_range", sql`${t.lateAttendancePercent} between 0 and 100`),
  check("event_settings_late_after_range", sql`${t.lateAfterMinutes} between 0 and 240`),
  check("event_settings_qr_seconds_range", sql`${t.qrValidSeconds} between 20 and 600`),
  check("event_settings_vote_window_valid", sql`(${t.publicVoteStartsAt} is null) = (${t.publicVoteEndsAt} is null) and (${t.publicVoteEndsAt} is null or ${t.publicVoteEndsAt} > ${t.publicVoteStartsAt})`),
  check("event_settings_retention_range", sql`${t.personalDataRetentionMonths} between 1 and 120`),
  check("event_settings_team_count_positive", sql`${t.teamCount} > 0`),
  check("event_settings_team_sizes_valid", sql`${t.programmersPerTeam} >= 0 and ${t.designersPerTeam} >= 0`),
  check("event_settings_rejection_bonus_valid", sql`${t.previousRejectionBonusPoints} >= 0`),
  check("event_settings_response_hours_positive", sql`${t.invitationResponseHours} > 0`),
  check("event_settings_grade_bonus_object", sql`jsonb_typeof(${t.gradeBonusPoints}) = 'object'`),
  check(
    "event_settings_email_domains_present",
    sql`${t.studentVerification} <> 'university_email' or cardinality(${t.studentEmailDomains}) > 0`,
  ),
]);

export const eventQuotas = pgTable("event_quotas", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  category: participantCategory("category").notNull(),
  capacity: integer("capacity").notNull(),
  filled: integer("filled").notNull().default(0),
  createdAt: createdAt(),
}, (t) => [
  unique("event_quotas_event_category_unique").on(t.eventId, t.category),
  check("event_quotas_filled_within_capacity", sql`${t.filled} >= 0 and ${t.filled} <= ${t.capacity}`),
]);

export const eventThemes = pgTable("event_themes", {
  id: id(),
  eventId: uuid("event_id").notNull().unique().references(() => events.id),
  logoFileId: uuid("logo_file_id").references(() => files.id),
  coverFileId: uuid("cover_file_id").references(() => files.id),
  backgroundFileId: uuid("background_file_id").references(() => files.id),
  colors: jsonb("colors").$type<Partial<ThemeColors>>().notNull().default({}),
  fontFamily: text("font_family"),
  homeLayout: jsonb("home_layout").$type<Partial<HomeLayout>>().notNull().default({}),
  createdAt: createdAt(),
}, (t) => [
  index("event_themes_logo_file_id_idx").on(t.logoFileId),
  index("event_themes_cover_file_id_idx").on(t.coverFileId),
  index("event_themes_background_file_id_idx").on(t.backgroundFileId),
]);

export const eventFaqs = pgTable("event_faqs", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  question: text("question").notNull(),
  answer: text("answer").notNull(),
  position: integer("position").notNull().default(0),
  createdAt: createdAt(),
}, (t) => [index("event_faqs_event_id_position_idx").on(t.eventId, t.position)]);
