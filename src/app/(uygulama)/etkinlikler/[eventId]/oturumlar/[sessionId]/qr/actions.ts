"use server";

import QRCode from "qrcode";
import { getDb } from "@/db/client";
import { getEnv } from "@/env";
import { AppError } from "@/lib/errors";
import { idField } from "@/lib/form-schemas";
import { logUnexpectedError } from "@/lib/log-error";
import { isRestricted } from "@/modules/auth/authorization";
import { createQrCode } from "@/modules/attendance/attendance";
import { assertSameOrigin, getActor } from "@/server/request";

export type QrResult = { svg: string; validSeconds: number } | { error: string };

/** Ekrandaki kod dolmadan yenisini ister. Yetki modülde denetlenir. */
export async function createQrAction(sessionId: string): Promise<QrResult> {
  try {
    await assertSameOrigin();
    const actor = await getActor();
    if (!actor || isRestricted(actor) || !idField.safeParse(sessionId).success) return { error: "Oturumun kapanmış. Yeniden giriş yap." };
    const { token, validSeconds } = await createQrCode(getDb(), actor, sessionId);
    const svg = await QRCode.toString(new URL(`/yoklama/${token}`, getEnv().APP_URL).toString(), { type: "svg", errorCorrectionLevel: "M", margin: 2 });
    return { svg: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`, validSeconds };
  } catch (error) {
    if (error instanceof AppError) return { error: error.message };
    logUnexpectedError("qr", error);
    return { error: "Kod üretilemedi. Tekrar dene." };
  }
}
