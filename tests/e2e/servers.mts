import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { request } from "node:http";
import { createServer } from "node:https";
import { generate } from "selfsigned";
import { HTTPS_APP_PORT, HTTPS_GAMES_PORT, INNER_APP_PORT, INNER_GAMES_PORT, HTTP_APP_PORT, HTTP_GAMES_PORT } from "./ports";

/**
 * Test sunucuları. Uygulama bir kez derlenir ve iki kez açılır: Edge, Chrome ve Firefox düz HTTP'yi, WebKit ise yayındaki gibi
 * HTTPS'li bir ters vekil sunucuyu kullanır. Safari'nin motoru `Secure` çerezleri localhost'ta bile HTTP'den kabul etmez.
 */
const children: ChildProcess[] = [];
const node = (args: string[], env: Record<string, string>) => {
  const child = spawn(process.execPath, args, { stdio: "inherit", env: { ...process.env, ...env } });
  child.on("exit", (code) => stop(code ?? 1));
  children.push(child);
};
function stop(code: number) {
  for (const child of children) { child.removeAllListeners("exit"); child.kill(); }
  process.exit(code);
}
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));

if (process.env.E2E_SKIP_BUILD !== "1") {
  const build = spawnSync(process.execPath, ["node_modules/next/dist/bin/next", "build"], { stdio: "inherit" });
  if (build.status !== 0) process.exit(build.status ?? 1);
}
function open(appPort: number, gamesPort: number, appUrl: string, gamesUrl: string) {
  node(["node_modules/next/dist/bin/next", "start", "-H", "localhost", "-p", String(appPort)], { APP_URL: appUrl, GAMES_URL: gamesUrl });
  // Oyun sunucusu dinleyeceği kapıyı adresten okur; vekilin arkasındayken iç adresle açılır.
  node(["--import", "tsx", "scripts/games-server.mts"], { APP_URL: appUrl, GAMES_URL: `http://127.0.0.1:${gamesPort}` });
}
open(HTTP_APP_PORT, HTTP_GAMES_PORT, `http://localhost:${HTTP_APP_PORT}`, `http://127.0.0.1:${HTTP_GAMES_PORT}`);
open(INNER_APP_PORT, INNER_GAMES_PORT, `https://localhost:${HTTPS_APP_PORT}`, `https://127.0.0.1:${HTTPS_GAMES_PORT}`);

for (const port of [HTTP_APP_PORT, INNER_APP_PORT]) {
  while (!(await fetch(`http://localhost:${port}/giris`).then((r) => r.ok, () => false))) await new Promise((r) => setTimeout(r, 300));
}

// Sertifika yalnızca bellekte durur ve bu çalıştırmayla birlikte yok olur.
const { private: key, cert } = await generate([{ name: "commonName", value: "localhost" }], { keySize: 2048 });
function proxy(outer: number, inner: number, host: string) {
  createServer({ key, cert }, (incoming, outgoing) => {
    const headers = { ...incoming.headers, "x-forwarded-proto": "https", "x-forwarded-for": incoming.headers["x-forwarded-for"] ?? "127.0.0.1" };
    const upstream = request({ host, port: inner, path: incoming.url, method: incoming.method, headers }, (response) => {
      outgoing.writeHead(response.statusCode!, response.rawHeaders);
      response.pipe(outgoing);
    });
    upstream.on("error", () => outgoing.destroy());
    outgoing.on("close", () => upstream.destroy());
    incoming.pipe(upstream);
  }).listen(outer, host);
}
proxy(HTTPS_GAMES_PORT, INNER_GAMES_PORT, "127.0.0.1");
proxy(HTTPS_APP_PORT, INNER_APP_PORT, "localhost");
