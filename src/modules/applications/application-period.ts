import { and, eq } from "drizzle-orm";
import type { Database, Transaction } from "@/db/client";
import { eventPhases, events } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { isPhaseOpen } from "../events/public-page";

/** Süre, sunucu saatiyle ve işlemin içinde denetlenir (yalnızca sayfadaki geri sayıma güvenilmez). */
export async function assertApplicationOpen(db: Database | Transaction, eventId: string) {
  const [event] = await db.select({ status: events.status }).from(events).where(eq(events.id, eventId));
  const phases = await db.select().from(eventPhases).where(and(eq(eventPhases.eventId, eventId), eq(eventPhases.type, "application")));
  if (event?.status !== "published" || !isPhaseOpen(phases, "application", new Date())) {
    throw new AppError("CLOSED", "Başvurular şu an kapalı.");
  }
  return phases[0];
}
