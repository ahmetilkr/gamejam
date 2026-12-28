import "server-only";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import type { Actor } from "@/modules/auth/authorization";
import { requireActorWho } from "./request";

/** Etkinlik sayfalarının ortak girişi: kimliği doğrular, yetkiyi denetler; olmayan kayıtta 404 verir. */
export async function requireEventActor(
  params: Promise<{ eventId: string }>, isAllowed: (actor: Actor, eventId: string) => boolean,
) {
  const { eventId } = await params;
  const actor = await requireActorWho((a) => z.uuid().safeParse(eventId).success && isAllowed(a, eventId));
  return { actor, eventId };
}

export async function orNotFound<T>(promise: Promise<T>): Promise<T> {
  try {
    return await promise;
  } catch (error) {
    if (error instanceof AppError && (error.code === "NOT_FOUND" || error.code === "FORBIDDEN")) notFound();
    throw error;
  }
}
