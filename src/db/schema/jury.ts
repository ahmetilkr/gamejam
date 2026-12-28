import { sql } from "drizzle-orm";
import {
  check, foreignKey, index, integer, numeric, pgEnum, pgTable, text, unique, uuid,
} from "drizzle-orm/pg-core";
import { createdAt, id, score, timestamptz } from "./_shared";
import { users } from "./accounts";
import { events } from "./events";
import { games } from "./jam";

export const evaluationStatus = pgEnum("evaluation_status", ["draft", "submitted"]);

export const juryCriteria = pgTable("jury_criteria", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  name: text("name").notNull(),
  minScore: score("min_score").notNull(),
  maxScore: score("max_score").notNull(),
  weight: score("weight").notNull(),
  createdAt: createdAt(),
}, (t) => [
  unique("jury_criteria_event_name_unique").on(t.eventId, t.name),
  unique("jury_criteria_id_event_unique").on(t.id, t.eventId),
  check("jury_criteria_score_range", sql`${t.maxScore} > ${t.minScore}`),
  check("jury_criteria_weight_range", sql`${t.weight} > 0 and ${t.weight} <= 100`),
]);

export const juryEvaluations = pgTable("jury_evaluations", {
  id: id(),
  eventId: uuid("event_id").notNull(),
  gameId: uuid("game_id").notNull(),
  jurorId: uuid("juror_id").notNull().references(() => users.id),
  status: evaluationStatus("status").notNull().default("draft"),
  feedback: text("feedback"),
  submittedAt: timestamptz("submitted_at"),
  createdAt: createdAt(),
}, (t) => [
  unique("jury_evaluations_game_juror_unique").on(t.gameId, t.jurorId),
  unique("jury_evaluations_id_event_unique").on(t.id, t.eventId),
  foreignKey({
    name: "jury_evaluations_game_event_fk",
    columns: [t.gameId, t.eventId], foreignColumns: [games.id, games.eventId],
  }),
  check("jury_evaluations_submitted_at_matches_status", sql`(${t.status} = 'submitted') = (${t.submittedAt} is not null)`),
  index("jury_evaluations_juror_id_idx").on(t.jurorId),
]);

export const juryScores = pgTable("jury_scores", {
  id: id(),
  eventId: uuid("event_id").notNull(),
  evaluationId: uuid("evaluation_id").notNull(),
  criterionId: uuid("criterion_id").notNull(),
  score: score("score").notNull(),
  createdAt: createdAt(),
}, (t) => [
  unique("jury_scores_evaluation_criterion_unique").on(t.evaluationId, t.criterionId),
  foreignKey({
    name: "jury_scores_evaluation_event_fk",
    columns: [t.evaluationId, t.eventId], foreignColumns: [juryEvaluations.id, juryEvaluations.eventId],
  }),
  foreignKey({
    name: "jury_scores_criterion_event_fk",
    columns: [t.criterionId, t.eventId], foreignColumns: [juryCriteria.id, juryCriteria.eventId],
  }),
  index("jury_scores_criterion_id_idx").on(t.criterionId),
]);

export const awardCategories = pgTable("award_categories", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  name: text("name").notNull(),
  createdAt: createdAt(),
}, (t) => [
  unique("award_categories_event_name_unique").on(t.eventId, t.name),
  unique("award_categories_id_event_unique").on(t.id, t.eventId),
]);

export const awards = pgTable("awards", {
  id: id(),
  eventId: uuid("event_id").notNull(),
  categoryId: uuid("category_id").notNull(),
  gameId: uuid("game_id").notNull(),
  rank: integer("rank").notNull(),
  createdAt: createdAt(),
}, (t) => [
  unique("awards_category_rank_unique").on(t.categoryId, t.rank),
  foreignKey({
    name: "awards_category_event_fk",
    columns: [t.categoryId, t.eventId], foreignColumns: [awardCategories.id, awardCategories.eventId],
  }),
  foreignKey({
    name: "awards_game_event_fk",
    columns: [t.gameId, t.eventId], foreignColumns: [games.id, games.eventId],
  }),
  check("awards_rank_positive", sql`${t.rank} > 0`),
  index("awards_game_id_idx").on(t.gameId),
]);

export const eventResults = pgTable("event_results", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  gameId: uuid("game_id").notNull(),
  finalScore: numeric("final_score", { precision: 8, scale: 4 }).notNull(),
  rank: integer("rank").notNull(),
  calculatedAt: timestamptz("calculated_at").notNull().defaultNow(),
  createdAt: createdAt(),
}, (t) => [
  unique("event_results_event_game_unique").on(t.eventId, t.gameId),
  foreignKey({
    name: "event_results_game_event_fk",
    columns: [t.gameId, t.eventId], foreignColumns: [games.id, games.eventId],
  }),
  check("event_results_rank_positive", sql`${t.rank} > 0`),
  index("event_results_game_id_idx").on(t.gameId),
]);

/**
 * Oyu veren `voter_key` ile tanınır; anahtarı yalnızca modules/voting üretir.
 * Girişli oyda anahtar hesaptan türetilir ve `voter_user_id` de dolar.
 */
export const publicVotes = pgTable("public_votes", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  gameId: uuid("game_id").notNull(),
  voterKey: text("voter_key").notNull(),
  voterUserId: uuid("voter_user_id").references(() => users.id),
  createdAt: createdAt(),
}, (t) => [
  unique("public_votes_event_voter_key_unique").on(t.eventId, t.voterKey),
  unique("public_votes_event_voter_user_unique").on(t.eventId, t.voterUserId),
  foreignKey({
    name: "public_votes_game_event_fk",
    columns: [t.gameId, t.eventId], foreignColumns: [games.id, games.eventId],
  }),
  check(
    "public_votes_user_key_consistent",
    sql`${t.voterUserId} is null or ${t.voterKey} = 'user:' || ${t.voterUserId}::text`,
  ),
  index("public_votes_game_id_idx").on(t.gameId),
  index("public_votes_voter_user_id_idx").on(t.voterUserId),
]);
