import { eq } from "drizzle-orm";
import type { Database } from "@/db/client";
import * as s from "@/db/schema";
import type { Actor } from "@/modules/auth/authorization";
import { saveTraining, type StaffRole } from "@/modules/trainings/program";
import { hours, openEvent } from "./application-fixtures";
import { roleActor, openSession } from "./auth-fixtures";

/** Etkinlikte rolü ve etkin katılımcı kaydı olan kişi. */
export async function participantActor(db: Database, eventId: string, category: "programmer" | "designer" = "programmer") {
  const { userId } = await roleActor(db, eventId, "participant");
  const [participant] = await db.insert(s.participants).values({ eventId, userId, category }).returning();
  return { actor: (await openSession(db, userId)).actor, participant };
}

/** Bir etkinlik, eğitmeni ve yardımcısıyla bir eğitim. */
export async function camp(db: Database, admin: Actor) {
  const event = await openEvent(db, admin);
  const instructor = await roleActor(db, event.id, "instructor");
  const assistant = await roleActor(db, event.id, "assistant_instructor");
  const training = await saveTraining(db, admin, event.id, null, {
    title: "Unity'ye giriş", description: null,
    staff: [{ userId: instructor.userId, role: "instructor" as StaffRole }, { userId: assistant.userId, role: "assistant_instructor" as StaffRole }],
  });
  return { event, instructor, assistant, training };
}

/** Oturumu geçmişte veya sürüyor olarak kurar; zaman kuralı testin konusu değilse doğrudan yazılır. */
export async function sessionAt(db: Database, training: { id: string; eventId: string }, startsInHours: number, plannedMinutes = 120) {
  const [session] = await db.insert(s.trainingSessions).values({ eventId: training.eventId, trainingId: training.id, startsAt: hours(startsInHours), plannedMinutes }).returning();
  return session;
}
export const notificationsOf = (db: Database, userId: string) => db.select().from(s.notifications).where(eq(s.notifications.userId, userId));
