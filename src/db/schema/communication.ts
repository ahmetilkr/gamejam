import { sql } from "drizzle-orm";
import {
  boolean, check, index, integer, jsonb, pgEnum, pgTable, text, unique, uuid,
} from "drizzle-orm/pg-core";
import { createdAt, id, timestamptz } from "./_shared";
import { eventRole, users } from "./accounts";
import { events } from "./events";

export type NotificationContent = { title: string; body: string; href?: string };

export const emailStatus = pgEnum("email_status", ["pending", "sending", "sent", "failed"]);
export const jobStatus = pgEnum("job_status", ["pending", "running", "succeeded", "failed"]);

/** `publishAt` gelecekteyse planlanmıştır; okuma anında sunucu saatiyle denetlenir. */
export const announcements = pgTable("announcements", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  title: text("title").notNull(),
  body: text("body").notNull(),
  publishAt: timestamptz("publish_at").notNull(),
  sendsEmail: boolean("sends_email").notNull().default(false),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: createdAt(),
}, (t) => [
  index("announcements_event_publish_at_idx").on(t.eventId, t.publishAt),
  index("announcements_created_by_idx").on(t.createdBy),
]);

export const announcementRoles = pgTable("announcement_roles", {
  id: id(),
  announcementId: uuid("announcement_id").notNull().references(() => announcements.id),
  role: eventRole("role").notNull(),
  createdAt: createdAt(),
}, (t) => [unique("announcement_roles_announcement_role_unique").on(t.announcementId, t.role)]);

export const notifications = pgTable("notifications", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => users.id),
  type: text("type").notNull(),
  content: jsonb("content").$type<NotificationContent>().notNull(),
  /** Aynı olay için ikinci bildirim oluşmaz. */
  dedupeKey: text("dedupe_key").unique(),
  readAt: timestamptz("read_at"),
  createdAt: createdAt(),
}, (t) => [index("notifications_user_created_at_idx").on(t.userId, t.createdAt)]);

export const emailTemplates = pgTable("email_templates", {
  id: id(),
  /** Boşsa bütün etkinliklerde kullanılan genel şablondur. */
  eventId: uuid("event_id").references(() => events.id),
  key: text("key").notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  createdAt: createdAt(),
}, (t) => [unique("email_templates_event_key_unique").on(t.eventId, t.key).nullsNotDistinct()]);

export const emailOutbox = pgTable("email_outbox", {
  id: id(),
  /** Etkinlikle ilgili iletide doludur; organizatör yalnızca kendi etkinliğinin iletilerini görür. */
  eventId: uuid("event_id").references(() => events.id),
  templateKey: text("template_key"),
  recipient: text("recipient").notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  status: emailStatus("status").notNull().default("pending"),
  attempts: integer("attempts").notNull().default(0),
  lastError: text("last_error"),
  nextAttemptAt: timestamptz("next_attempt_at").notNull().defaultNow(),
  sentAt: timestamptz("sent_at"),
  idempotencyKey: text("idempotency_key").notNull().unique(),
  createdAt: createdAt(),
}, (t) => [
  check("email_outbox_attempts_not_negative", sql`${t.attempts} >= 0`),
  check("email_outbox_sent_at_matches_status", sql`(${t.status} = 'sent') = (${t.sentAt} is not null)`),
  index("email_outbox_event_created_at_idx").on(t.eventId, t.createdAt),
  index("email_outbox_status_next_attempt_idx").on(t.status, t.nextAttemptAt),
]);

export const jobs = pgTable("jobs", {
  id: id(),
  type: text("type").notNull(),
  payload: jsonb("payload").notNull().default({}),
  runAt: timestamptz("run_at").notNull().defaultNow(),
  status: jobStatus("status").notNull().default("pending"),
  attempts: integer("attempts").notNull().default(0),
  lastError: text("last_error"),
  idempotencyKey: text("idempotency_key").notNull().unique(),
  createdAt: createdAt(),
}, (t) => [
  check("jobs_attempts_not_negative", sql`${t.attempts} >= 0`),
  index("jobs_status_run_at_idx").on(t.status, t.runAt),
]);
