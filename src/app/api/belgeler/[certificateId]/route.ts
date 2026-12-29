import { z } from "zod";
import { getDb } from "@/db/client";
import { getEnv } from "@/env";
import { pdfResponse } from "@/lib/pdf";
import { isRestricted } from "@/modules/auth/authorization";
import { findDownloadable } from "@/modules/certificates/certificates";
import { renderCertificate } from "@/modules/certificates/certificate-pdf";
import { getStorage } from "@/modules/files/storage";
import { getActor } from "@/server/request";

export async function GET(_request: Request, { params }: RouteContext<"/api/belgeler/[certificateId]">) {
  const { certificateId } = await params;
  const actor = await getActor();
  const certificate = actor && !isRestricted(actor) && z.uuid().safeParse(certificateId).success ? await findDownloadable(getDb(), actor, certificateId) : null;
  if (!certificate) return new Response("Bulunamadı", { status: 404 });
  return pdfResponse(certificate.certificateNo, await renderCertificate(getDb(), getStorage(), certificate, getEnv().APP_URL));
}
