import { randomUUID } from "node:crypto";
import type { Database } from "@/db/client";
import * as s from "@/db/schema";

// Bütün veriler sentetiktir; adresler ayrılmış example.test alan adındadır.
const key = () => randomUUID().slice(0, 8);

export async function createUser(db: Database) {
  const [user] = await db.insert(s.users)
    .values({ email: `kisi-${key()}@example.test`, fullName: "Deneme Kişisi" }).returning();
  return user;
}

export async function createEvent(db: Database) {
  const [event] = await db.insert(s.events)
    .values({ name: "Deneme Jam", slug: `deneme-${key()}`, year: 2027 }).returning();
  return event;
}

export async function createDepartment(db: Database) {
  const [faculty] = await db.insert(s.faculties).values({ name: `Fakülte ${key()}` }).returning();
  const [department] = await db.insert(s.departments).values({ facultyId: faculty.id, name: "Bölüm" }).returning();
  return department;
}

export async function applicationValues(db: Database, eventId: string): Promise<typeof s.applications.$inferInsert> {
  return {
    eventId, departmentId: (await createDepartment(db)).id, fullName: "Deneme Adayı",
    studentNo: `SENTETIK-${key()}`, phone: "0000000000", email: `aday-${key()}@example.test`,
    gradeYear: 2, category: "programmer",
  };
}

export async function createParticipant(db: Database, eventId: string) {
  const user = await createUser(db);
  const [participant] = await db.insert(s.participants)
    .values({ eventId, userId: user.id, category: "programmer" }).returning();
  return participant;
}

export async function createTeam(db: Database, eventId: string) {
  const name = `takim-${key()}`;
  const [team] = await db.insert(s.teams).values({ eventId, name, slug: name }).returning();
  return team;
}

export async function createGame(db: Database, eventId: string) {
  const team = await createTeam(db, eventId);
  const [game] = await db.insert(s.games)
    .values({ eventId, teamId: team.id, name: "Deneme Oyunu", slug: `oyun-${key()}` }).returning();
  return game;
}

export async function createSession(db: Database, eventId: string) {
  const [training] = await db.insert(s.trainings).values({ eventId, title: "Deneme Eğitimi" }).returning();
  const [session] = await db.insert(s.trainingSessions)
    .values({ eventId, trainingId: training.id, startsAt: new Date(), plannedMinutes: 60 }).returning();
  return session;
}

/** Drizzle, PostgreSQL hatasını `cause` içinde taşır. */
export const violates = (code: string, constraint?: string) => ({
  cause: { code, ...(constraint && { constraint }) },
});
export const UNIQUE = "23505";
export const FOREIGN_KEY = "23503";
export const CHECK = "23514";
export const RESTRICT = "23001";
