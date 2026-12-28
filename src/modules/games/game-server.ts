import { createServer, type ServerResponse } from "node:http";
import { and, eq } from "drizzle-orm";
import type { Database } from "@/db/client";
import { files, gameVersions } from "@/db/schema";
import { logUnexpectedError } from "@/lib/log-error";
import type { FileStorage } from "../files/storage";
import { createGameReader, isPlayUrlValid } from "./html5";

const TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", mjs: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", json: "application/json", wasm: "application/wasm",
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", ico: "image/x-icon", bmp: "image/bmp",
  mp3: "audio/mpeg", ogg: "audio/ogg", wav: "audio/wav", m4a: "audio/mp4", mp4: "video/mp4", webm: "video/webm", ttf: "font/ttf", otf: "font/otf", woff: "font/woff", woff2: "font/woff2", txt: "text/plain; charset=utf-8", xml: "text/xml; charset=utf-8",
};

/**
 * Oyunların başlıkları. `sandbox` oyunu kaynağı olmayan ayrı bir belgeye çevirir: çerez, depolama ve ana site
 * erişimi yoktur. Ağ istekleri yalnızca bu sunucuya gider; sayfa yalnızca uygulamanın içine gömülebilir (26.23).
 */
const securityHeaders = (appUrl: string) => ({
  "Content-Security-Policy": [
    "sandbox allow-scripts allow-pointer-lock", "default-src 'self' data: blob:", "script-src 'self' blob: 'unsafe-inline' 'unsafe-eval'", "style-src 'self' 'unsafe-inline'",
    "worker-src 'self' blob:", "form-action 'none'", "base-uri 'none'", "object-src 'none'", `frame-ancestors ${new URL(appUrl).origin}`,
  ].join("; "),
  "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()", "Cross-Origin-Resource-Policy": "cross-origin",
  // Kaynağı olmayan belgenin kendi dosyalarını okuyabilmesi için; çerezle istek yapılamaz.
  "Access-Control-Allow-Origin": "*",
});

/** Ana uygulamadan ayrı kökende çalışan, yalnızca HTML5 oyun dosyası veren sunucu. */
export function createGameServer(options: { db: Database; storage: FileStorage; secret: string; appUrl: string }) {
  const read = createGameReader(options.storage);
  const headers = securityHeaders(options.appUrl);
  const end = (response: ServerResponse, status: number) => { response.writeHead(status, { ...headers, "Content-Type": "text/plain; charset=utf-8" }); response.end(status === 404 ? "Bulunamadı" : "Hata"); };
  return createServer(async (request, response) => {
    try {
      if (request.method !== "GET" && request.method !== "HEAD") return end(response, 404);
      const match = /^\/([0-9a-f-]{36})\/(\d{10}\.[\w-]{43})\/(.+)$/.exec(decodeURIComponent(new URL(request.url ?? "/", "http://oyun").pathname));
      if (!match || !isPlayUrlValid(options.secret, match[1], match[2])) return end(response, 404);
      const [row] = await options.db.select({ root: gameVersions.html5Root, storageKey: files.storageKey, sizeBytes: files.sizeBytes }).from(gameVersions).innerJoin(files, eq(files.id, gameVersions.fileId))
        .where(and(eq(gameVersions.id, match[1]), eq(gameVersions.isHtml5, true), eq(files.scanStatus, "clean")));
      const entry = row && await read(row, `${row.root ?? ""}${match[3]}`);
      if (!entry) return end(response, 404);
      // Unity gibi motorlar dosyaları önceden sıkıştırır: "oyun.wasm.gz" sıkıştırılmış wasm olarak bildirilir.
      const packed = /\.(gz|br)$/i.exec(match[3]);
      const extension = (packed ? match[3].slice(0, -packed[0].length) : match[3]).split(".").at(-1)!.toLowerCase();
      response.writeHead(200, {
        ...headers, "Content-Type": TYPES[extension] ?? "application/octet-stream", "Content-Length": entry.size, "Cache-Control": "private, max-age=3600",
        ...(packed && { "Content-Encoding": packed[1].toLowerCase() === "gz" ? "gzip" : "br" }),
      });
      if (request.method === "HEAD") { entry.stream.destroy(); response.end(); return; }
      response.on("close", () => entry.stream.destroy());
      entry.stream.on("error", (error) => { logUnexpectedError("game file", error); response.destroy(); });
      entry.stream.pipe(response);
    } catch (error) {
      if (error instanceof URIError) return end(response, 404);
      logUnexpectedError("game server", error);
      if (!response.headersSent) end(response, 500); else response.destroy();
    }
  });
}
