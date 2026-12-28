import { eq } from "drizzle-orm";
import type { Database } from "@/db/client";
import * as s from "@/db/schema";
import type { Actor } from "@/modules/auth/authorization";
import { saveGameDetails, submitVersion } from "@/modules/games/games";
import { updateEventPhases } from "@/modules/events/management";
import { hours, openEvent } from "./application-fixtures";
import { participantActor } from "./camp-fixtures";

/** Yarışması sürüyor (varsayılan) veya bitmiş, iki takımlı etkinlik. */
export async function jam(db: Database, admin: Actor, teamCount = 2) {
  const event = await openEvent(db, admin);
  await setJam(db, admin, event.id, -5, 5);
  const teams = [];
  for (let i = 1; i <= teamCount; i++) {
    const [team] = await db.insert(s.teams).values({ eventId: event.id, name: `Takım ${i}`, slug: `takim-${i}` }).returning();
    const { actor, participant } = await participantActor(db, event.id);
    await db.insert(s.teamMembers).values({ eventId: event.id, teamId: team.id, participantId: participant.id });
    teams.push({ team, actor, participant });
  }
  return { event, teams };
}
export const setJam = (db: Database, admin: Actor, eventId: string, startsIn: number, endsIn: number) => updateEventPhases(db, admin, eventId, [
  { type: "application", startsAt: hours(-200), endsAt: hours(-100) }, { type: "jam", startsAt: hours(startsIn), endsAt: hours(endsIn) },
]);

export const gameDetails = (name = "Yıldız Avı") => ({
  name, description: "Kısa bir platform oyunu", genre: "Platform", engine: "Godot", technologies: ["GDScript"], videoUrl: null, repositoryUrl: null, howToPlay: "Ok tuşları", coverToken: null, credits: [],
});
export const noRoot = async () => "";
export async function submittedGame(db: Database, actor: Actor, teamId: string, name?: string) {
  await saveGameDetails(db, actor, teamId, gameDetails(name));
  await submitVersion(db, actor, teamId, { fileToken: null, url: "https://oyun.example.test/v1", isHtml5: false, note: null }, noRoot);
  return (await db.select().from(s.games).where(eq(s.games.teamId, teamId)))[0];
}
