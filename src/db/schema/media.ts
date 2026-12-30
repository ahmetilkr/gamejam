import { sql } from "drizzle-orm";
import {
  check, foreignKey, index, integer, pgEnum, pgTable, text, unique, uuid,
} from "drizzle-orm/pg-core";
import { createdAt, id, timestamptz } from "./_shared";
import { users } from "./accounts";
import { events } from "./events";
import { files } from "./files";
import { teams } from "./teams";

export const mediaVisibility = pgEnum("media_visibility", ["public", "event_members", "private"]);
export const moderationStatus = pgEnum("moderation_status", ["pending", "approved", "rejected"]);
export const reportStatus = pgEnum("report_status", ["open", "accepted", "dismissed"]);

export const albums = pgTable("albums", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  title: text("title").notNull(),
  description: text("description"),
  visibility: mediaVisibility("visibility").notNull().default("event_members"),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: createdAt(),
}, (t) => [
  unique("albums_id_event_unique").on(t.id, t.eventId),
  index("albums_event_id_idx").on(t.eventId),
  index("albums_created_by_idx").on(t.createdBy),
]);

export const mediaPosts = pgTable("media_posts", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  albumId: uuid("album_id"),
  authorId: uuid("author_id").notNull().references(() => users.id),
  caption: text("caption"),
  visibility: mediaVisibility("visibility").notNull().default("event_members"),
  moderationStatus: moderationStatus("moderation_status").notNull().default("pending"),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({
    name: "media_posts_album_event_fk",
    columns: [t.albumId, t.eventId], foreignColumns: [albums.id, albums.eventId],
  }),
  index("media_posts_event_created_at_idx").on(t.eventId, t.createdAt),
  index("media_posts_album_id_idx").on(t.albumId),
  index("media_posts_author_id_idx").on(t.authorId),
]);

export const mediaItems = pgTable("media_items", {
  id: id(),
  postId: uuid("post_id").notNull().references(() => mediaPosts.id),
  fileId: uuid("file_id").notNull().references(() => files.id),
  altText: text("alt_text"),
  /** Paylaşanın yazdığı çekim zamanı; bu alandan önceki kayıtlarda boştur, yerine paylaşım zamanı geçer. */
  takenAt: timestamptz("taken_at"),
  position: integer("position").notNull().default(0),
  createdAt: createdAt(),
}, (t) => [
  unique("media_items_post_file_unique").on(t.postId, t.fileId),
  index("media_items_file_id_idx").on(t.fileId),
]);

export const mediaLikes = pgTable("media_likes", {
  id: id(),
  postId: uuid("post_id").notNull().references(() => mediaPosts.id),
  userId: uuid("user_id").notNull().references(() => users.id),
  createdAt: createdAt(),
}, (t) => [
  unique("media_likes_post_user_unique").on(t.postId, t.userId),
  index("media_likes_user_id_idx").on(t.userId),
]);

export const mediaComments = pgTable("media_comments", {
  id: id(),
  postId: uuid("post_id").notNull().references(() => mediaPosts.id),
  authorId: uuid("author_id").notNull().references(() => users.id),
  body: text("body").notNull(),
  hiddenAt: timestamptz("hidden_at"),
  createdAt: createdAt(),
}, (t) => [
  index("media_comments_post_created_at_idx").on(t.postId, t.createdAt),
  index("media_comments_author_id_idx").on(t.authorId),
]);

export const mediaTags = pgTable("media_tags", {
  id: id(),
  postId: uuid("post_id").notNull().references(() => mediaPosts.id),
  userId: uuid("user_id").references(() => users.id),
  teamId: uuid("team_id").references(() => teams.id),
  createdAt: createdAt(),
}, (t) => [
  check("media_tags_user_or_team", sql`num_nonnulls(${t.userId}, ${t.teamId}) = 1`),
  unique("media_tags_post_user_unique").on(t.postId, t.userId),
  unique("media_tags_post_team_unique").on(t.postId, t.teamId),
  index("media_tags_user_id_idx").on(t.userId),
  index("media_tags_team_id_idx").on(t.teamId),
]);

export const mediaReports = pgTable("media_reports", {
  id: id(),
  postId: uuid("post_id").notNull().references(() => mediaPosts.id),
  reporterId: uuid("reporter_id").notNull().references(() => users.id),
  reason: text("reason").notNull(),
  status: reportStatus("status").notNull().default("open"),
  createdAt: createdAt(),
}, (t) => [
  unique("media_reports_post_reporter_unique").on(t.postId, t.reporterId),
  index("media_reports_reporter_id_idx").on(t.reporterId),
  index("media_reports_status_idx").on(t.status),
]);
