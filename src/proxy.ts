import { NextResponse, type NextRequest } from "next/server";
import { getEnv } from "@/env";
import { contentSecurityPolicy } from "@/server/content-security-policy";
import { createRequestLimiter, kindOf, REQUEST_LIMITS } from "@/server/request-limit";

const limit = createRequestLimiter({ ...REQUEST_LIMITS, read: getEnv().READS_PER_MINUTE ?? REQUEST_LIMITS.read });

/** Her istekte çalışır: istek sınırı ve içerik güvenliği başlığı. Yetki burada değil, sayfada ve işlemde denetlenir. */
export function proxy(request: NextRequest) {
  const { APP_URL, GAMES_URL, NODE_ENV } = getEnv();
  const { pathname } = request.nextUrl;
  const wait = limit(kindOf(request.method, pathname), request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "bilinmiyor");
  if (wait !== null) return new NextResponse("Çok fazla istek geldi. Biraz sonra tekrar dene.", { status: 429, headers: { "Retry-After": String(wait), "Content-Type": "text/plain; charset=utf-8" } });

  const isHttps = APP_URL.startsWith("https:");
  const headers = new Headers(request.headers);
  // Dosya yolları kendi, daha dar ilkesini gönderir.
  const policy = pathname.startsWith("/api/") ? null : contentSecurityPolicy({
    nonce: Buffer.from(crypto.getRandomValues(new Uint8Array(18))).toString("base64"), gamesOrigin: new URL(GAMES_URL).origin, isDevelopment: NODE_ENV === "development", isHttps,
  });
  if (policy) headers.set("Content-Security-Policy", policy); // Next.js rastgele değeri buradan okur
  const response = NextResponse.next({ request: { headers } });
  if (policy) response.headers.set("Content-Security-Policy", policy);
  if (isHttps) response.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  return response;
}

export const config = { matcher: "/((?!_next/static|_next/image|favicon.ico).*)" };
