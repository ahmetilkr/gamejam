"use server";

import { z } from "zod";
import { getDb } from "@/db/client";
import { checkInWithQr } from "@/modules/attendance/attendance";
import { memberAction } from "@/server/action";

export const checkInAction = memberAction(z.object({ token: z.string().min(1).max(200) }), async ({ token }, actor) => {
  const { status, title } = await checkInWithQr(getDb(), actor, token);
  return `${title}: yoklaman alındı${status === "late" ? ", geç katılım olarak yazıldı" : ""}.`;
});
