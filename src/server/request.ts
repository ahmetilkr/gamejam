import "server-only";
import { isIP } from "node:net";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/db/client";
import { AppError } from "@/lib/errors";
import type { Actor } from "@/modules/auth/authorization";
import { SESSION_ABSOLUTE_HOURS } from "@/modules/auth/config";
import { resolveActor, type ClientInfo } from "@/modules/auth/sessions";

const isProduction = process.env.NODE_ENV === "production";
/** `__Host-` öneki çerezi yalnızca HTTPS'e ve bu alan adına bağlar; yerelde HTTP kullanıldığı için takılmaz. */
const SESSION_COOKIE = isProduction ? "__Host-session" : "session";

export async function setSessionCookie(token: string) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, secure: isProduction, sameSite: "lax", path: "/", maxAge: SESSION_ABSOLUTE_HOURS * 3600,
  });
}
export async function clearSessionCookie() {
  (await cookies()).set(SESSION_COOKIE, "", {
    httpOnly: true, secure: isProduction, sameSite: "lax", path: "/", maxAge: 0,
  });
}
export const readSessionToken = async () => (await cookies()).get(SESSION_COOKIE)?.value;

/** Aynı istekte bir kez okunur; istekler arasında saklanmaz, bu yüzden iptaller hemen etkilidir. */
export const getActor = cache(async (): Promise<Actor | null> => {
  const token = await readSessionToken();
  return token ? resolveActor(getDb(), token) : null;
});

/** Sayfalar için: giriş yoksa girişe, şifre değişimi bekleniyorsa o sayfaya yönlendirir. */
export async function requireActor(options: { allowPasswordChange?: boolean } = {}): Promise<Actor> {
  const actor = await getActor();
  if (!actor) redirect("/giris");
  if (actor.mustChangePassword && !options.allowPasswordChange) redirect("/sifre-degistir");
  return actor;
}

/** Yetkisiz sayfa ile olmayan sayfa aynı görünür; kaydın varlığı belli olmaz. */
export async function requireActorWho(isAllowed: (actor: Actor) => boolean) {
  const actor = await requireActor();
  if (!isAllowed(actor)) notFound();
  return actor;
}

export async function getClientInfo(): Promise<ClientInfo> {
  const store = await headers();
  // Son değer, uygulamaya en yakın sunucunun yazdığıdır; öncekileri istemci uydurabilir.
  const ip = store.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "";
  return { ip: isIP(ip) ? ip : null, userAgent: store.get("user-agent") };
}

/**
 * CSRF: Next.js Server Action'larda Origin ile Host'u karşılaştırır, ancak Origin yoksa isteği geçirir.
 * Burada tarayıcının gönderdiği işaretlerden en az biri aynı kaynağı kanıtlamak zorundadır.
 */
export async function assertSameOrigin() {
  const store = await headers();
  const site = store.get("sec-fetch-site");
  const origin = store.get("origin");
  const sameHost = origin !== null && URL.canParse(origin) && new URL(origin).host === store.get("host");
  if (site ? site !== "same-origin" || (origin !== null && !sameHost) : !sameHost) {
    throw new AppError("FORBIDDEN", "İstek doğrulanamadı. Sayfayı yenileyip tekrar dene.");
  }
}
