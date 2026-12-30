import { asc, inArray } from "drizzle-orm";
import type { Database } from "@/db/client";
import { eventPhases, type events } from "@/db/schema";

type Phase = Pick<typeof eventPhases.$inferSelect, "type" | "startsAt" | "endsAt">;
type Status = (typeof events.$inferSelect)["status"];

/** Etkinliğin sokağındaki yedi durak; sırası etkinliğin gidişidir. Menü grupları da bu adları kullanır. */
export const STOPS = [
  { slug: "basvuru", name: "Başvuru" }, { slug: "kabul", name: "Kabul" }, { slug: "kamp", name: "Kamp" }, { slug: "takimlar", name: "Takımlar" },
  { slug: "jam", name: "Game Jam" }, { slug: "juri", name: "Jüri" }, { slug: "yayin", name: "Yayın" },
] as const;

/** Aşama sürerken durduğu durak ve bitince geçilen durak. */
const STOP_OF: Record<Phase["type"], [during: number, after: number]> = { application: [0, 1], training: [2, 3], jam: [4, 5], results: [5, 6] };

/** Etkinliğin şu an olduğu durak. Başlamadıysa -1, arşivdeyse durak sayısı kadardır: hepsi bitmiştir. */
export function currentStop(status: Status, phases: Phase[], now: Date): number {
  if (status === "archived") return STOPS.length;
  if (status === "draft") return -1;
  return Math.max(-1, ...phases.filter((p) => p.startsAt <= now).map((p) => STOP_OF[p.type][p.endsAt <= now ? 1 : 0]));
}
export type StopState = "past" | "now" | "next";
export const stopState = (index: number, current: number): StopState => (index < current ? "past" : index === current ? "now" : "next");

/** Yetkiyi çağıran sayfa denetler. */
export const listPhases = async (db: Database, eventIds: string[]) => (eventIds.length
  ? db.select().from(eventPhases).where(inArray(eventPhases.eventId, eventIds)).orderBy(asc(eventPhases.startsAt)) : []);
