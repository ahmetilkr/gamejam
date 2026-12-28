import { createDatabase } from "../src/db/client";
import { parseEnv } from "../src/env";
import { createLocalStorage } from "../src/modules/files/storage";
import { createGameServer } from "../src/modules/games/game-server";

// HTML5 oyunlar ana uygulamadan ayrı kökende çalışır; bu süreç yalnızca oyun dosyası verir.
const env = parseEnv(process.env);
const { db, close } = createDatabase(env.DATABASE_URL);
const url = new URL(env.GAMES_URL);
const server = createGameServer({ db, storage: createLocalStorage(env.STORAGE_DIR), secret: env.GAMES_SECRET, appUrl: env.APP_URL });
server.listen(Number(url.port || 3001), url.hostname, () => console.log(`[oyunlar] ${env.GAMES_URL}`));
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => { server.closeAllConnections(); server.close(() => void close()); });
