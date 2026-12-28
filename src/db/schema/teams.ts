import { sql } from "drizzle-orm";
import {
  check, foreignKey, index, integer, jsonb, pgEnum, pgTable, text, unique, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";
import { createdAt, id, timestamptz } from "./_shared";
import { users } from "./accounts";
import { participants } from "./applications";
import { events } from "./events";
import { files } from "./files";

export const creativeInputKind = pgEnum("creative_input_kind", ["concept", "color", "sentence"]);
export const teamGenerationStatus = pgEnum("team_generation_status", ["preview", "applied", "cancelled"]);
export const teamChangeAction = pgEnum("team_change_action", ["added", "removed", "left", "transferred"]);

export type TeamRules = { teamCount: number; programmersPerTeam: number; designersPerTeam: number };
/** Üretilen takım: üyeler katılımcı kimliğiyle durur. */
export type TeamDraft = { name: string; memberIds: string[] };

export const creativeInputTypes = pgTable("creative_input_types", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  kind: creativeInputKind("kind").notNull(),
  requiredCount: integer("required_count").notNull(),
  dueAt: timestamptz("due_at").notNull(),
  createdAt: createdAt(),
}, (t) => [
  unique("creative_input_types_event_kind_unique").on(t.eventId, t.kind),
  unique("creative_input_types_id_event_unique").on(t.id, t.eventId),
  check("creative_input_types_required_count_positive", sql`${t.requiredCount} > 0`),
]);

export const creativeInputs = pgTable("creative_inputs", {
  id: id(),
  eventId: uuid("event_id").notNull(),
  participantId: uuid("participant_id").notNull(),
  inputTypeId: uuid("input_type_id").notNull(),
  position: integer("position").notNull(),
  value: text("value").notNull(),
  createdAt: createdAt(),
}, (t) => [
  unique("creative_inputs_participant_type_position_unique").on(t.participantId, t.inputTypeId, t.position),
  foreignKey({
    name: "creative_inputs_participant_event_fk",
    columns: [t.participantId, t.eventId], foreignColumns: [participants.id, participants.eventId],
  }),
  foreignKey({
    name: "creative_inputs_input_type_event_fk",
    columns: [t.inputTypeId, t.eventId], foreignColumns: [creativeInputTypes.id, creativeInputTypes.eventId],
  }),
  check("creative_inputs_position_positive", sql`${t.position} > 0`),
  check("creative_inputs_value_not_blank", sql`length(btrim(${t.value})) > 0`),
  index("creative_inputs_input_type_id_idx").on(t.inputTypeId),
]);

export const teamGenerations = pgTable("team_generations", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  rules: jsonb("rules").$type<TeamRules>().notNull(),
  seed: text("seed").notNull(),
  result: jsonb("result").$type<TeamDraft[]>().notNull(),
  status: teamGenerationStatus("status").notNull().default("preview"),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: createdAt(),
}, (t) => [
  unique("team_generations_id_event_unique").on(t.id, t.eventId),
  uniqueIndex("team_generations_one_applied_per_event").on(t.eventId).where(sql`${t.status} = 'applied'`),
  index("team_generations_event_id_idx").on(t.eventId),
  index("team_generations_created_by_idx").on(t.createdBy),
]);

export const teams = pgTable("teams", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  /** Elle açılan takımda boştur. */
  generationId: uuid("generation_id"),
  name: text("name").notNull(),
  slug: text("slug").notNull(),
  logoFileId: uuid("logo_file_id").references(() => files.id),
  profile: text("profile"),
  repositoryUrl: text("repository_url"),
  createdAt: createdAt(),
}, (t) => [
  unique("teams_event_name_unique").on(t.eventId, t.name),
  unique("teams_event_slug_unique").on(t.eventId, t.slug),
  unique("teams_id_event_unique").on(t.id, t.eventId),
  foreignKey({
    name: "teams_generation_event_fk",
    columns: [t.generationId, t.eventId], foreignColumns: [teamGenerations.id, teamGenerations.eventId],
  }),
  index("teams_generation_id_idx").on(t.generationId),
  index("teams_logo_file_id_idx").on(t.logoFileId),
]);

export const teamMembers = pgTable("team_members", {
  id: id(),
  eventId: uuid("event_id").notNull(),
  teamId: uuid("team_id").notNull(),
  participantId: uuid("participant_id").notNull(),
  joinedAt: timestamptz("joined_at").notNull().defaultNow(),
  leftAt: timestamptz("left_at"),
  createdAt: createdAt(),
}, (t) => [
  uniqueIndex("team_members_one_active_per_participant").on(t.participantId).where(sql`${t.leftAt} is null`),
  foreignKey({
    name: "team_members_team_event_fk",
    columns: [t.teamId, t.eventId], foreignColumns: [teams.id, teams.eventId],
  }),
  foreignKey({
    name: "team_members_participant_event_fk",
    columns: [t.participantId, t.eventId], foreignColumns: [participants.id, participants.eventId],
  }),
  check("team_members_left_after_joined", sql`${t.leftAt} >= ${t.joinedAt}`),
  index("team_members_team_id_idx").on(t.teamId),
  index("team_members_participant_id_idx").on(t.participantId),
]);

export const teamChanges = pgTable("team_changes", {
  id: id(),
  teamId: uuid("team_id").notNull().references(() => teams.id),
  participantId: uuid("participant_id").notNull().references(() => participants.id),
  action: teamChangeAction("action").notNull(),
  reason: text("reason").notNull(),
  changedBy: uuid("changed_by").notNull().references(() => users.id),
  createdAt: createdAt(),
}, (t) => [
  check("team_changes_reason_not_blank", sql`length(btrim(${t.reason})) > 0`),
  index("team_changes_team_id_idx").on(t.teamId),
  index("team_changes_participant_id_idx").on(t.participantId),
  index("team_changes_changed_by_idx").on(t.changedBy),
]);
