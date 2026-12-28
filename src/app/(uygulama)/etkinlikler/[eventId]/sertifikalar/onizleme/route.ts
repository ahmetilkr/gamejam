import { getDb } from "@/db/client";
import { getEnv } from "@/env";
import { AppError } from "@/lib/errors";
import { pdfResponse } from "@/lib/pdf";
import { getSampleCertificate } from "@/modules/certificates/certificates";
import { renderCertificate } from "@/modules/certificates/certificate-pdf";
import { getStorage } from "@/modules/files/storage";
import { exportRoute } from "@/server/export";

/** Kayıtlı metinle örnek belge; numarası doğrulamada bulunmaz. */
export const GET = (request: Request, { params }: RouteContext<"/etkinlikler/[eventId]/sertifikalar/onizleme">) => exportRoute(params, async (actor, eventId) => {
  const sample = await getSampleCertificate(getDb(), actor, eventId, new URL(request.url).searchParams.get("tur") ?? "");
  if (!sample) throw new AppError("NOT_FOUND", "Belge bulunamadı.");
  return pdfResponse("ornek-belge", await renderCertificate(getDb(), getStorage(), sample, getEnv().APP_URL));
});
