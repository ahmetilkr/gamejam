import { getDb } from "@/db/client";
import { AppError } from "@/lib/errors";
import { isRestricted, managesAnyEvent } from "@/modules/auth/authorization";
import { compareEvents } from "@/modules/reports/reports";
import { reportResponse } from "@/server/report-response";
import { getActor } from "@/server/request";

export async function GET(request: Request) {
  const actor = await getActor();
  const notFound = () => new Response("Bulunamadı", { status: 404 });
  if (!actor || isRestricted(actor) || !managesAnyEvent(actor)) return notFound();
  try {
    return await reportResponse(new URL(request.url).searchParams.get("tur") ?? "", "Yıllara göre karşılaştırma", [await compareEvents(getDb(), actor)]);
  } catch (error) {
    if (error instanceof AppError) return notFound();
    throw error;
  }
}
