import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

/** `PG_BIN` yazılmazsa Windows'taki varsayılan kurulum, o da yoksa PATH kullanılır. */
const folder = process.env.PG_BIN ?? (existsSync("C:\\Program Files\\PostgreSQL\\18\\bin") ? "C:\\Program Files\\PostgreSQL\\18\\bin" : "");

/** Şifre komut satırına değil ortam değişkenine yazılır; süreç listesinde görünmez. */
export function runPg(tool: "pg_dump" | "pg_restore", url: string, args: string[]) {
  const { hostname, port, username, password, pathname } = new URL(url);
  const result = spawnSync(path.join(folder, tool), ["-h", hostname, "-p", port || "5432", "-U", decodeURIComponent(username), "-d", pathname.slice(1), ...args], {
    env: { ...process.env, PGPASSWORD: decodeURIComponent(password) }, stdio: ["ignore", "inherit", "inherit"],
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${tool} ${result.status} koduyla bitti.`);
}
