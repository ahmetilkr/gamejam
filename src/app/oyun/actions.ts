"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";
import { getDb } from "@/db/client";
import { idField } from "@/lib/form-schemas";
import { castVote } from "@/modules/voting/votes";
import { publicAction } from "@/server/action";
import { getActor, getClientInfo } from "@/server/request";
import { VOTER_COOKIE } from "./voter";

export const voteAction = publicAction(z.object({ gameId: idField }), async ({ gameId }) => {
  const [actor, { ip }, store] = await Promise.all([getActor(), getClientInfo(), cookies()]);
  // Girişsiz oylama açıksa tarayıcıya bir kimlik verilir; çerezi silen yeniden oy verebilir, bu sınır belgelerde yazılıdır.
  let anonymousId = store.get(VOTER_COOKIE)?.value;
  if (!actor && !z.uuid().safeParse(anonymousId).success) {
    anonymousId = randomUUID();
    store.set(VOTER_COOKIE, anonymousId, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 60 });
  }
  await castVote(getDb(), gameId, actor ? { userId: actor.userId } : { anonymousId }, ip);
  revalidatePath("/oyun", "layout");
  return "Oyun kaydedildi, teşekkürler.";
});
