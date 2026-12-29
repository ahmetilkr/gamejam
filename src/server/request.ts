import "server-only";
import { isIP } from "node:net";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/db/client";
import { AppError } from "@/lib/errors";
import type { Actor } from "@/modules/auth/authorization";
import { LOGIN_CHALLENGE_MINUTES, SESSION_ABSOLUTE_HOURS } from "@/modules/auth/config";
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
/** Şifresi doğrulanmış girişin belirteci; oturum değildir, yalnızca kod sayfasında işe yarar. */
const CHALLENGE_COOKIE = isProduction ? "__Host-login-step" : "login-step";
export async function setChallengeCookie(token: string | null) {
  (await cookies()).set(CHALLENGE_COOKIE, token ?? "", {
    httpOnly: true, secure: isProduction, sameSite: "strict", path: "/", maxAge: token ? LOGIN_CHALLENGE_MINUTES * 60 : 0,
  });
}
export const readChallengeToken = async () => (await cookies()).get(CHALLENGE_COOKIE)?.value;
export const readSessionToken = async () => (await cookies()).get(SESSION_COOKIE)?.value;

/** Aynı istekte bir kez okunur; istekler arasında saklanmaz, bu yüzden iptaller hemen etkilidir. */
export const getActor = cache(async (): Promise<Actor | null> => {
  const token = await readSessionToken();
  return token ? resolveActor(getDb(), token) : null;
});

export type AccountStep = { allowPasswordChange?: boolean; allowTwoFactorSetup?: boolean };
/** Bekleyen hesap adımı varsa kişiyi o sayfaya gönderir. */
export function redirectToPendingStep(actor: Actor, allowed: AccountStep) {
  if (actor.mustChangePassword) {
    if (!allowed.allowPasswordChange) redirect("/sifre-degistir");
  } else if (actor.mustEnableTwoFactor && !allowed.allowTwoFactorSetup) redirect("/profil/iki-asamali");
}

/** Sayfalar için: giriş yoksa girişe, bekleyen hesap adımı varsa o sayfaya yönlendirir. */
export async function requireActor(options: AccountStep = {}): Promise<Actor> {
  const actor = await getActor();
  if (!actor) redirect("/giris");
  redirectToPendingStep(actor, options);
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
