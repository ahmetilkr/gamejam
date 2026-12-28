import { sql } from "drizzle-orm";
import {
  type AnyPgColumn, boolean, check, index, inet, pgEnum, pgTable, text, unique, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";
import { createdAt, id, timestamptz } from "./_shared";
import { applications } from "./applications";
import { events } from "./events";
import { files } from "./files";

export const userStatus = pgEnum("user_status", ["active", "inactive"]);
export const eventRole = pgEnum("event_role", [
  "organizer", "instructor", "assistant_instructor", "jury", "participant",
]);
export const tokenPurpose = pgEnum("token_purpose", [
  "account_activation", "password_reset", "application_access", "email_verification",
]);

export const attemptKind = pgEnum("attempt_kind", ["login", "password_reset", "password_change", "upload", "application", "application_link", "vote", "signup"]);

export const users = pgTable("users", {
  id: id(),
  email: text("email").notNull(),
  /** Aktivasyon bağlantısı kullanılana kadar boştur. */
  passwordHash: text("password_hash"),
  fullName: text("full_name").notNull(),
  phone: text("phone"),
  avatarFileId: uuid("avatar_file_id").references((): AnyPgColumn => files.id),
  status: userStatus("status").notNull().default("active"),
  isSystemAdmin: boolean("is_system_admin").notNull().default(false),
  mustChangePassword: boolean("must_change_password").notNull().default(false),
  createdAt: createdAt(),
}, (t) => [
  uniqueIndex("users_email_lower_unique").on(sql`lower(${t.email})`),
  index("users_avatar_file_id_idx").on(t.avatarFileId),
]);

export const eventRoles = pgTable("event_roles", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => users.id),
  eventId: uuid("event_id").notNull().references(() => events.id),
  role: eventRole("role").notNull(),
  revokedAt: timestamptz("revoked_at"),
  createdAt: createdAt(),
}, (t) => [
  unique("event_roles_user_event_role_unique").on(t.userId, t.eventId, t.role),
  index("event_roles_event_id_role_idx").on(t.eventId, t.role),
]);

export const sessions = pgTable("sessions", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => users.id),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamptz("expires_at").notNull(),
  /** Boşta kalma süresi buradan hesaplanır. */
  lastSeenAt: timestamptz("last_seen_at").notNull().defaultNow(),
  revokedAt: timestamptz("revoked_at"),
  ip: inet("ip"),
  userAgent: text("user_agent"),
  createdAt: createdAt(),
}, (t) => [index("sessions_user_id_idx").on(t.userId)]);

export const oneTimeTokens = pgTable("one_time_tokens", {
  id: id(),
  userId: uuid("user_id").references(() => users.id),
  applicationId: uuid("application_id").references(() => applications.id),
  purpose: tokenPurpose("purpose").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamptz("expires_at").notNull(),
  usedAt: timestamptz("used_at"),
  createdAt: createdAt(),
}, (t) => [
  check("one_time_tokens_exactly_one_owner", sql`num_nonnulls(${t.userId}, ${t.applicationId}) = 1`),
  index("one_time_tokens_user_id_idx").on(t.userId),
  index("one_time_tokens_application_id_idx").on(t.applicationId),
]);

export const loginAttempts = pgTable("login_attempts", {
  id: id(),
  kind: attemptKind("kind").notNull().default("login"),
  email: text("email").notNull(),
  ip: inet("ip"),
  succeeded: boolean("succeeded").notNull(),
  createdAt: createdAt(),
}, (t) => [
  index("login_attempts_kind_email_created_at_idx").on(t.kind, sql`lower(${t.email})`, t.createdAt),
  index("login_attempts_kind_ip_created_at_idx").on(t.kind, t.ip, t.createdAt),
]);
