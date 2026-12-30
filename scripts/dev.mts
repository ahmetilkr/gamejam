import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { connect } from "node:net";
import { warmRoutes } from "./warm-routes.mjs";

/**
 * Uygulamayı, arka plan sürecini ve oyun sunucusunu birlikte açar ve birlikte kapatır.
 *   npm run dev    Geliştirme: kod değişince yenilenir. Sayfalar açılıştan sonra arka planda hazırlanır (warm-routes.mts).
 *   npm run hizli  Önce hepsini derler, sonra yayındaki gibi hızlı çalışır; kod değişince yeniden başlatmak gerekir.
 */
const [mode, ...rest] = process.argv.slice(2);
const isFast = mode === "--hizli";
const nextArgs = isFast ? rest : process.argv.slice(2);
const portIndex = nextArgs.findIndex((arg) => arg === "-p" || arg === "--port");
const port = Number(portIndex >= 0 ? nextArgs[portIndex + 1] : 3000);
const next = "node_modules/next/dist/bin/next";

if (isFast) {
  const isBusy = await new Promise<boolean>((resolve) => {
    const socket = connect({ port, host: "localhost" }, () => { socket.destroy(); resolve(true); });
    socket.on("error", () => resolve(false));
  });
  if (isBusy) {
    console.error(`${port} kapısı dolu. Site zaten açık olabilir; o terminalde Ctrl+C ile kapatıp yeniden dene.`);
    process.exit(1);
  }
  console.log("Site derleniyor, yarım dakika kadar sürer…");
  const build = spawnSync(process.execPath, [next, "build"], { stdio: ["ignore", "ignore", "inherit"] });
  if (build.status !== 0) {
    console.error("Derleme başarısız. Ayrıntı için: npm run build");
    process.exit(1);
  }
}

const node = (...args: string[]) => spawn(process.execPath, args, { stdio: "inherit" });
const background = (script: string) => (isFast
  ? node("--env-file=.env", "--import", "tsx", script)
  : node("node_modules/tsx/dist/cli.mjs", "watch", "--clear-screen=false", "--env-file=.env", script));
const children: ChildProcess[] = [
  node(next, isFast ? "start" : "dev", "-H", "localhost", ...nextArgs),
  background("scripts/worker.mts"),
  background("scripts/games-server.mts"),
];
const warming = new AbortController();
let isClosing = false;
function closeAll(code: number) {
  if (isClosing) return;
  isClosing = true;
  warming.abort();
  for (const child of children) child.kill();
  process.exitCode = code;
}
for (const child of children) child.on("exit", (code) => closeAll(code ?? 0));
process.on("SIGINT", () => closeAll(0));
process.on("SIGTERM", () => closeAll(0));
if (!isFast) await warmRoutes(`http://localhost:${port}`, warming.signal);
