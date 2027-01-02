import { createServer } from "node:http";
import next from "next";
import { createDatabase } from "../src/db/client";
import { parseEnv } from "../src/env";
import { logUnexpectedError } from "../src/lib/log-error";
import { createLocalStorage } from "../src/modules/files/storage";
import { createGameServer } from "../src/modules/games/game-server";
import { createHostRouter } from "../src/server/host-routing";

// Yayındaki sunucu: uygulama ve HTML5 oyunlar tek kapıdan (PORT) verilir, istekler alan adına göre ayrılır.
// HOST yazılmazsa yalnızca bu makineden erişilir; HTTPS'i öndeki ters vekil sunucu sağlar. Önce "npm run build" gerekir.
const env = parseEnv(process.env);
if (env.NODE_ENV !== "production") throw new Error("Bu sunucu yalnızca NODE_ENV=production ile açılır.");
const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? "127.0.0.1";
const pickTarget = createHostRouter(env.APP_URL, env.GAMES_URL);

// Next.js, yönlendirmeyle biten işlemlerde gidilecek sayfayı sunucunun kendisinden ister. Adres yazılmazsa bunu HTTPS ile dener ve başaramaz; "next start" da aynı değişkeni doldurur.
const internalHost = `127.0.0.1:${port}`;
process.env.__NEXT_PRIVATE_ORIGIN = `http://${internalHost}`;

const app = next({ dev: false, hostname: host, port });
await app.prepare();
const handleApp = app.getRequestHandler();

const { db, close } = createDatabase(env.DATABASE_URL);
const games = createGameServer({ db, storage: createLocalStorage(env.STORAGE_DIR), secret: env.GAMES_SECRET, appUrl: env.APP_URL });

const server = createServer((request, response) => {
  const isInternal = request.headers.host === internalHost && request.socket.remoteAddress === "127.0.0.1";
  const target = pickTarget(request.headers.host) ?? (isInternal ? "app" : null);
  if (target === "games") return void games.emit("request", request, response);
  if (target === null) {
    response.writeHead(421, { "Content-Type": "text/plain; charset=utf-8" });
    return void response.end("Bu adres tanınmıyor.");
  }
  // Uygulama alan adını yalnızca Host'tan öğrenir; istemcinin yazabileceği bu başlık Server Action denetimini etkilemesin.
  delete request.headers["x-forwarded-host"];
  handleApp(request, response).catch((error: unknown) => {
    logUnexpectedError("server", error);
    response.destroy();
  });
});
server.listen(port, host, () => console.log(`[site] ${host}:${port} → ${env.APP_URL}, oyunlar ${env.GAMES_URL}`));

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    server.close(() => void Promise.allSettled([app.close(), close()]).then(() => process.exit(0)));
    setTimeout(() => process.exit(0), 10_000).unref(); // açık kalan indirme kapanışı bekletmesin
  });
}
