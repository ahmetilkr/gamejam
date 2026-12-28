import { sql } from "drizzle-orm";
import {
  boolean, check, foreignKey, index, integer, pgEnum, pgTable, text, unique, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";
import { createdAt, id, timestamptz } from "./_shared";
import { users } from "./accounts";
import { participants } from "./applications";
import { events } from "./events";
import { files } from "./files";
import { teams } from "./teams";

export const taskStatus = pgEnum("task_status", ["todo", "in_progress", "done"]);
export const supportStatus = pgEnum("support_status", ["open", "in_progress", "resolved"]);
export const gameStatus = pgEnum("game_status", ["draft", "submitted", "published", "unpublished"]);

/** Yarışma teması erken sızmasın diye `events` dışında tutulur (26.11). */
export const jamTopics = pgTable("jam_topics", {
  id: id(),
  eventId: uuid("event_id").notNull().unique().references(() => events.id),
  topic: text("topic").notNull(),
  revealAt: timestamptz("reveal_at").notNull(),
  createdAt: createdAt(),
});

export const deadlineExtensions = pgTable("deadline_extensions", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  /** Boşsa uzatma bütün takımlar içindir. */
  teamId: uuid("team_id"),
  newDeadline: timestamptz("new_deadline").notNull(),
  reason: text("reason").notNull(),
  grantedBy: uuid("granted_by").notNull().references(() => users.id),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({
    name: "deadline_extensions_team_event_fk",
    columns: [t.teamId, t.eventId], foreignColumns: [teams.id, teams.eventId],
  }),
  check("deadline_extensions_reason_not_blank", sql`length(btrim(${t.reason})) > 0`),
  index("deadline_extensions_event_id_idx").on(t.eventId),
  index("deadline_extensions_team_id_idx").on(t.teamId),
  index("deadline_extensions_granted_by_idx").on(t.grantedBy),
]);

export const teamTasks = pgTable("team_tasks", {
  id: id(),
  teamId: uuid("team_id").notNull().references(() => teams.id),
  title: text("title").notNull(),
  assigneeId: uuid("assignee_id").references(() => participants.id),
  status: taskStatus("status").notNull().default("todo"),
  createdAt: createdAt(),
}, (t) => [
  index("team_tasks_team_id_idx").on(t.teamId),
  index("team_tasks_assignee_id_idx").on(t.assigneeId),
]);

export const devlogs = pgTable("devlogs", {
  id: id(),
  teamId: uuid("team_id").notNull().references(() => teams.id),
  authorId: uuid("author_id").notNull().references(() => users.id),
  body: text("body").notNull(),
  createdAt: createdAt(),
}, (t) => [
  index("devlogs_team_created_at_idx").on(t.teamId, t.createdAt),
  index("devlogs_author_id_idx").on(t.authorId),
]);

export const supportRequests = pgTable("support_requests", {
  id: id(),
  teamId: uuid("team_id").notNull().references(() => teams.id),
  subject: text("subject").notNull(),
  status: supportStatus("status").notNull().default("open"),
  assigneeId: uuid("assignee_id").references(() => users.id),
  createdAt: createdAt(),
}, (t) => [
  index("support_requests_team_id_idx").on(t.teamId),
  index("support_requests_assignee_id_idx").on(t.assigneeId),
]);

export const supportMessages = pgTable("support_messages", {
  id: id(),
  requestId: uuid("request_id").notNull().references(() => supportRequests.id),
  authorId: uuid("author_id").notNull().references(() => users.id),
  body: text("body").notNull(),
  createdAt: createdAt(),
}, (t) => [
  index("support_messages_request_created_at_idx").on(t.requestId, t.createdAt),
  index("support_messages_author_id_idx").on(t.authorId),
]);

export const games = pgTable("games", {
  id: id(),
  eventId: uuid("event_id").notNull(),
  teamId: uuid("team_id").notNull().unique(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  description: text("description"),
  genre: text("genre"),
  engine: text("engine"),
  technologies: text("technologies").array().notNull().default(sql`'{}'::text[]`),
  coverFileId: uuid("cover_file_id").references(() => files.id),
  videoUrl: text("video_url"),
  repositoryUrl: text("repository_url"),
  howToPlay: text("how_to_play"),
  status: gameStatus("status").notNull().default("draft"),
  publishedBy: uuid("published_by").references(() => users.id),
  createdAt: createdAt(),
}, (t) => [
  unique("games_id_event_unique").on(t.id, t.eventId),
  foreignKey({
    name: "games_team_event_fk",
    columns: [t.teamId, t.eventId], foreignColumns: [teams.id, teams.eventId],
  }),
  check("games_published_has_publisher", sql`${t.status} <> 'published' or ${t.publishedBy} is not null`),
  index("games_event_id_idx").on(t.eventId),
  index("games_cover_file_id_idx").on(t.coverFileId),
  index("games_published_by_idx").on(t.publishedBy),
]);

export const gameMedia = pgTable("game_media", {
  id: id(),
  gameId: uuid("game_id").notNull().references(() => games.id),
  fileId: uuid("file_id").notNull().references(() => files.id),
  caption: text("caption"),
  position: integer("position").notNull().default(0),
  createdAt: createdAt(),
}, (t) => [
  unique("game_media_game_file_unique").on(t.gameId, t.fileId),
  index("game_media_file_id_idx").on(t.fileId),
]);

export const gameCredits = pgTable("game_credits", {
  id: id(),
  gameId: uuid("game_id").notNull().references(() => games.id),
  participantId: uuid("participant_id").notNull().references(() => participants.id),
  contribution: text("contribution").notNull(),
  createdAt: createdAt(),
}, (t) => [
  unique("game_credits_game_participant_contribution_unique").on(t.gameId, t.participantId, t.contribution),
  index("game_credits_participant_id_idx").on(t.participantId),
]);

export const gameVersions = pgTable("game_versions", {
  id: id(),
  gameId: uuid("game_id").notNull().references(() => games.id),
  versionNo: integer("version_no").notNull(),
  fileId: uuid("file_id").references(() => files.id),
  url: text("url"),
  submittedBy: uuid("submitted_by").notNull().references(() => users.id),
  submittedAt: timestamptz("submitted_at").notNull().defaultNow(),
  isHtml5: boolean("is_html5").notNull().default(false),
  /** Arşiv içinde index.html'in bulunduğu klasör; kökteyse boştur. */
  html5Root: text("html5_root"),
  note: text("note"),
  isFinal: boolean("is_final").notNull().default(false),
  createdAt: createdAt(),
}, (t) => [
  unique("game_versions_game_version_unique").on(t.gameId, t.versionNo),
  uniqueIndex("game_versions_one_final_per_game").on(t.gameId).where(sql`${t.isFinal}`),
  check("game_versions_version_no_positive", sql`${t.versionNo} > 0`),
  check("game_versions_file_or_url", sql`num_nonnulls(${t.fileId}, ${t.url}) = 1`),
  index("game_versions_file_id_idx").on(t.fileId),
  index("game_versions_submitted_by_idx").on(t.submittedBy),
]);
