import "server-only";
import { cookies } from "next/headers";
import { getActor } from "@/server/request";

export const VOTER_COOKIE = "oy-kimligi";
/** Oy veren: giriş yaptıysa hesabı, yapmadıysa tarayıcı kimliği. */
export async function getVoter() {
  const actor = await getActor();
  return actor ? { userId: actor.userId } : { anonymousId: (await cookies()).get(VOTER_COOKIE)?.value };
}
