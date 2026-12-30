import { and, asc, desc, eq, exists, inArray } from "drizzle-orm";
import type { Database } from "@/db/client";
import { eventPhases, eventQuotas, events, eventThemes, games } from "@/db/schema";
import { listPublishedGames } from "../games/games";
import { isPhaseOpen, nextMilestone } from "./public-page";

export type Season = "bahar" | "yaz" | "guz" | "kis";
type PhaseType = (typeof eventPhases.$inferSelect)["type"];
type Phase = Pick<typeof eventPhases.$inferSelect, "type" | "startsAt" | "endsAt">;

const SEASON_NAMES: [RegExp, Season][] = [[/sonbahar|güz/, "guz"], [/bahar/, "bahar"], [/yaz(?![ıi])/, "yaz"], [/kış/, "kis"]];
const MONTH_SEASONS: Season[] = ["kis", "kis", "bahar", "bahar", "bahar", "yaz", "yaz", "yaz", "guz", "guz", "guz", "kis"];

/** Kapağı olmayan etkinliğin resmi: önce adındaki mevsim, yoksa yarışmanın ayı. */
export function seasonOf(name: string, date: Date | undefined): Season {
  const lower = name.toLocaleLowerCase("tr");
  return SEASON_NAMES.find(([pattern]) => pattern.test(lower))?.[1] ?? MONTH_SEASONS[(date ?? new Date()).getMonth()];
}

const RUNNING_LABELS: Record<PhaseType, string> = { application: "Başvurular açık", training: "Eğitim kampı sürüyor", jam: "Yarışma sürüyor", results: "Sonuçlar açıklanıyor" };
export function eventStateLabel(status: "draft" | "published" | "archived", phases: Phase[], now: Date) {
  if (status === "archived") return "Tamamlandı";
  const milestone = nextMilestone(phases, now);
  if (!milestone) return phases.length > 0 ? "Tamamlandı" : "Tarihler yakında";
  return milestone.kind === "ends" ? RUNNING_LABELS[milestone.type] : milestone.type === "application" ? "Başvurular yakında" : "Hazırlık sürüyor";
}

/** Ana sayfa: öne çıkan etkinlik, diğerleri ve geçmiş bir yarışmanın oyunları. "Liste dışı" ve özel etkinlikler görünmez. */
export async function getHomePage(db: Database, now: Date) {
  const isPublic = eq(events.visibility, "public");
  const select = () => db.select({ id: events.id, name: events.name, slug: events.slug, year: events.year, location: events.location, description: events.description, status: events.status, coverFileId: eventThemes.coverFileId })
    .from(events).leftJoin(eventThemes, eq(eventThemes.eventId, events.id));
  const [published, lastArchived, [gamesEvent]] = await Promise.all([
    select().where(and(isPublic, eq(events.status, "published"))).orderBy(desc(events.year), asc(events.name)),
    select().where(and(isPublic, eq(events.status, "archived"))).orderBy(desc(events.year), desc(events.createdAt)).limit(1),
    db.select({ id: events.id, name: events.name, slug: events.slug }).from(events)
      .where(and(isPublic, inArray(events.status, ["published", "archived"]), exists(db.select({ id: games.id }).from(games).where(and(eq(games.eventId, events.id), eq(games.status, "published"))))))
      .orderBy(desc(events.year), desc(events.createdAt)).limit(1),
  ]);
  const rows = [...published, ...lastArchived];
  const ids = rows.map((e) => e.id);
  const [phases, quotas, publishedGames] = await Promise.all([
    ids.length > 0 ? db.select().from(eventPhases).where(inArray(eventPhases.eventId, ids)).orderBy(asc(eventPhases.startsAt)) : [],
    ids.length > 0 ? db.select().from(eventQuotas).where(inArray(eventQuotas.eventId, ids)) : [],
    gamesEvent ? listPublishedGames(db, gamesEvent.id) : [],
  ]);
  const list = rows.map((event) => {
    const own = phases.filter((p) => p.eventId === event.id);
    const find = (type: PhaseType) => own.find((p) => p.type === type);
    return {
      ...event, application: find("application"), training: find("training"), jam: find("jam"),
      quotas: quotas.filter((q) => q.eventId === event.id && q.capacity > 0).sort((a, b) => b.category.localeCompare(a.category)).map(({ category, capacity }) => ({ category, capacity })),
      isApplicationOpen: event.status === "published" && isPhaseOpen(own, "application", now), milestone: event.status === "published" ? nextMilestone(own, now) : null,
      state: eventStateLabel(event.status, own, now), season: seasonOf(event.name, find("jam")?.startsAt),
    };
  });
  // Önce başvurusu ilk kapanacak etkinlik, sonra süren veya en yakın olan.
  const soonest = (candidates: typeof list) => candidates.toSorted((a, b) => +a.milestone!.at - +b.milestone!.at)[0];
  const featured = soonest(list.filter((e) => e.isApplicationOpen)) ?? soonest(list.filter((e) => e.milestone)) ?? list.at(0) ?? null;
  return { featured, others: list.filter((e) => e !== featured), pastGames: gamesEvent ? { event: gamesEvent, games: publishedGames.slice(0, 3) } : null };
}
export type HomeEvent = NonNullable<Awaited<ReturnType<typeof getHomePage>>["featured"]>;
