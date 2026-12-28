import { spawn, type ChildProcess } from "node:child_process";

// Geliştirmede uygulama, arka plan süreci ve oyun sunucusu birlikte açılır ve birlikte kapanır.
const node = (...args: string[]) => spawn(process.execPath, args, { stdio: "inherit" });
const children: ChildProcess[] = [
  node("node_modules/next/dist/bin/next", "dev", "-H", "localhost", ...process.argv.slice(2)),
  node("node_modules/tsx/dist/cli.mjs", "watch", "--clear-screen=false", "--env-file=.env", "scripts/worker.mts"),
  node("node_modules/tsx/dist/cli.mjs", "watch", "--clear-screen=false", "--env-file=.env", "scripts/games-server.mts"),
];
let isClosing = false;
function closeAll(code: number) {
  if (isClosing) return;
  isClosing = true;
  for (const child of children) child.kill();
  process.exitCode = code;
}
for (const child of children) child.on("exit", (code) => closeAll(code ?? 0));
process.on("SIGINT", () => closeAll(0));
process.on("SIGTERM", () => closeAll(0));
