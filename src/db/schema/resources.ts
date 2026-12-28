import { sql } from "drizzle-orm";
import {
  check, date, foreignKey, index, integer, jsonb, pgEnum, pgTable, text, unique, uuid,
} from "drizzle-orm/pg-core";
import { createdAt, id, money, timestamptz } from "./_shared";
import { users } from "./accounts";
import { events, type ThemeColors } from "./events";
import { files } from "./files";
import { taskStatus } from "./jam";
import { teams } from "./teams";

export const supportKind = pgEnum("sponsor_support_kind", ["cash", "in_kind"]);
export const budgetDirection = pgEnum("budget_direction", ["income", "expense"]);
export const mealType = pgEnum("meal_type", ["breakfast", "lunch", "dinner", "snack"]);

export const sponsors = pgTable("sponsors", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  name: text("name").notNull(),
  logoFileId: uuid("logo_file_id").references(() => files.id),
  url: text("url"),
  category: text("category"),
  createdAt: createdAt(),
}, (t) => [
  unique("sponsors_event_name_unique").on(t.eventId, t.name),
  index("sponsors_logo_file_id_idx").on(t.logoFileId),
]);

export const sponsorSupports = pgTable("sponsor_supports", {
  id: id(),
  sponsorId: uuid("sponsor_id").notNull().references(() => sponsors.id),
  kind: supportKind("kind").notNull(),
  description: text("description"),
  value: money("value").notNull(),
  createdAt: createdAt(),
}, (t) => [
  check("sponsor_supports_value_not_negative", sql`${t.value} >= 0`),
  index("sponsor_supports_sponsor_id_idx").on(t.sponsorId),
]);

export const budgetCategories = pgTable("budget_categories", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  name: text("name").notNull(),
  direction: budgetDirection("direction").notNull(),
  createdAt: createdAt(),
}, (t) => [unique("budget_categories_event_name_direction_unique").on(t.eventId, t.name, t.direction)]);

/** Eğitmen maliyeti buraya yazılmaz; `earnings` ve `earning_adjustments` toplamından okunur. */
export const budgetEntries = pgTable("budget_entries", {
  id: id(),
  categoryId: uuid("category_id").notNull().references(() => budgetCategories.id),
  description: text("description").notNull(),
  plannedAmount: money("planned_amount").notNull().default("0"),
  actualAmount: money("actual_amount"),
  entryDate: date("entry_date").notNull(),
  createdAt: createdAt(),
}, (t) => [
  check("budget_entries_amounts_not_negative", sql`${t.plannedAmount} >= 0 and ${t.actualAmount} >= 0`),
  index("budget_entries_category_id_idx").on(t.categoryId),
]);

export const equipment = pgTable("equipment", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  name: text("name").notNull(),
  quantity: integer("quantity").notNull(),
  createdAt: createdAt(),
}, (t) => [
  unique("equipment_id_event_unique").on(t.id, t.eventId),
  unique("equipment_event_name_unique").on(t.eventId, t.name),
  check("equipment_quantity_not_negative", sql`${t.quantity} >= 0`),
]);

export const workspaces = pgTable("workspaces", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  name: text("name").notNull(),
  capacity: integer("capacity"),
  createdAt: createdAt(),
}, (t) => [
  unique("workspaces_id_event_unique").on(t.id, t.eventId),
  unique("workspaces_event_name_unique").on(t.eventId, t.name),
  check("workspaces_capacity_positive", sql`${t.capacity} > 0`),
]);

export const allocations = pgTable("allocations", {
  id: id(),
  eventId: uuid("event_id").notNull(),
  teamId: uuid("team_id").notNull(),
  equipmentId: uuid("equipment_id"),
  workspaceId: uuid("workspace_id"),
  quantity: integer("quantity").notNull().default(1),
  startsAt: timestamptz("starts_at").notNull(),
  endsAt: timestamptz("ends_at").notNull(),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({
    name: "allocations_team_event_fk",
    columns: [t.teamId, t.eventId], foreignColumns: [teams.id, teams.eventId],
  }),
  foreignKey({
    name: "allocations_equipment_event_fk",
    columns: [t.equipmentId, t.eventId], foreignColumns: [equipment.id, equipment.eventId],
  }),
  foreignKey({
    name: "allocations_workspace_event_fk",
    columns: [t.workspaceId, t.eventId], foreignColumns: [workspaces.id, workspaces.eventId],
  }),
  check("allocations_equipment_or_workspace", sql`num_nonnulls(${t.equipmentId}, ${t.workspaceId}) = 1`),
  check("allocations_quantity_positive", sql`${t.quantity} > 0`),
  check("allocations_ends_after_start", sql`${t.endsAt} > ${t.startsAt}`),
  index("allocations_team_id_idx").on(t.teamId),
  index("allocations_equipment_id_idx").on(t.equipmentId),
  index("allocations_workspace_id_idx").on(t.workspaceId),
]);

export const mealPlans = pgTable("meal_plans", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  mealDate: date("meal_date").notNull(),
  meal: mealType("meal").notNull(),
  headcount: integer("headcount").notNull(),
  cost: money("cost").notNull().default("0"),
  createdAt: createdAt(),
}, (t) => [
  unique("meal_plans_event_date_meal_unique").on(t.eventId, t.mealDate, t.meal),
  check("meal_plans_values_not_negative", sql`${t.headcount} >= 0 and ${t.cost} >= 0`),
]);

export const organizerTasks = pgTable("organizer_tasks", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  title: text("title").notNull(),
  assigneeId: uuid("assignee_id").references(() => users.id),
  dueAt: timestamptz("due_at"),
  status: taskStatus("status").notNull().default("todo"),
  createdAt: createdAt(),
}, (t) => [
  index("organizer_tasks_event_id_idx").on(t.eventId),
  index("organizer_tasks_assignee_id_idx").on(t.assigneeId),
]);

export type ArchivedGame = { id: string; slug: string; name: string; team: string; genre: string | null; coverFileId: string | null };
/** Arşivlendiği andaki herkese açık bilgiler. Öğrenci numarası, iletişim, transkript, ortalama ve ücret buraya hiç yazılmaz (18.13). */
export type ArchiveSummary = {
  name: string; year: number; location: string | null; description: string | null;
  phases: { type: "application" | "training" | "jam" | "results"; startsAt: string; endsAt: string }[];
  organizers: string[]; instructors: string[]; jury: string[];
  sponsors: { name: string; category: string | null; url: string | null; logoFileId: string | null }[];
  trainings: { title: string; instructors: string[]; sessions: { startsAt: string; minutes: number }[] }[];
  topic: string | null; teams: { name: string; members: string[] }[]; games: ArchivedGame[];
  results: { ranking: { rank: number; name: string; team: string; score: number }[]; awards: { category: string; rank: number; name: string; team: string }[]; favourites: string[] } | null;
  stats: { applications: number; participants: number; teams: number; games: number; trainingHours: number; attendanceRate: number | null };
};
export type ArchivedTheme = { colors: Partial<ThemeColors>; fontFamily: string | null; logoFileId: string | null; coverFileId: string | null; backgroundFileId: string | null };

/** Yayımlanan özet; etkinlik arşivlenince yazılır. */
export const eventArchives = pgTable("event_archives", {
  id: id(),
  eventId: uuid("event_id").notNull().unique().references(() => events.id),
  summary: jsonb("summary").$type<ArchiveSummary>().notNull(),
  themeSnapshot: jsonb("theme_snapshot").$type<ArchivedTheme>().notNull(),
  archivedAt: timestamptz("archived_at").notNull().defaultNow(),
  createdAt: createdAt(),
});
