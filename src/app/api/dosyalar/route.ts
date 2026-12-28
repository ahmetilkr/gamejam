import { z } from "zod";
import { getDb } from "@/db/client";
import { filePurpose } from "@/db/schema";
import { getEnv } from "@/env";
import { AppError, type AppErrorCode } from "@/lib/errors";
import { logUnexpectedError } from "@/lib/log-error";
import { createMalwareScanner } from "@/modules/files/scanner";
import { getStorage } from "@/modules/files/storage";
import { receiveUpload } from "@/modules/files/uploads";
import { registerAttempt } from "@/modules/auth/rate-limit";
import { assertSameOrigin, getActor, getClientInfo } from "@/server/request";

const query = z.object({ amac: z.enum(filePurpose.enumValues), etkinlik: z.uuid(), ad: z.string().min(1).max(300) });
const STATUS: Partial<Record<AppErrorCode, number>> = { FORBIDDEN: 403, FILE_REJECTED: 422, STORAGE_FULL: 413, TOO_MANY_ATTEMPTS: 429 };

/** Dosya gövdede ham olarak gelir; bellekte toplanmaz, akış halinde denetlenir. */
export async function POST(request: Request) {
  try {
    await assertSameOrigin();
    const parsed = query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!parsed.success || !request.body) return Response.json({ message: "Geçersiz istek." }, { status: 400 });
    const actor = await getActor();
    if (!actor) {
      const { ip } = await getClientInfo();
      await registerAttempt(getDb(), { kind: "upload", email: `ip:${ip ?? "bilinmiyor"}`, ip });
    }
    const { amac, etkinlik, ad } = parsed.data;
    const stored = await receiveUpload(getDb(), getStorage(), actor, {
      purpose: amac, eventId: etkinlik, name: ad, body: request.body as unknown as AsyncIterable<Uint8Array>,
    }, createMalwareScanner(getEnv().MALWARE_SCANNER));
    return Response.json({ token: stored.token, name: stored.name, sizeBytes: stored.sizeBytes }, { status: 201 });
  } catch (error) {
    if (error instanceof AppError) return Response.json({ message: error.message }, { status: STATUS[error.code] ?? 400 });
    logUnexpectedError("upload", error);
    return Response.json({ message: "Dosya yüklenemedi. Tekrar dene." }, { status: 500 });
  }
}
