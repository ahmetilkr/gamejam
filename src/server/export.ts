import "server-only";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import { isRestricted, type Actor } from "@/modules/auth/authorization";
import { getActor } from "./request";

/** Dışa aktarma adreslerinin ortak girişi; yetkisiz istek ile olmayan kayıt aynı yanıtı alır. */
export async function exportRoute(params: Promise<{ eventId: string }>, build: (actor: Actor, eventId: string) => Promise<Response>) {
  const notFound = () => new Response("Bulunamadı", { status: 404 });
  const { eventId } = await params;
  const actor = await getActor();
  if (!actor || isRestricted(actor) || !z.uuid().safeParse(eventId).success) return notFound();
  try {
    return await build(actor, eventId);
  } catch (error) {
    if (error instanceof AppError) return notFound();
    throw error;
  }
}
