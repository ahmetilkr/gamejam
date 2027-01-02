import { spawn, spawnSync } from "node:child_process";
import { homedir } from "node:os";
import path from "node:path";

/**
 * Son kaydedilen (commit edilmiş) kodu sunucuya gönderir ve siteyi yeniler: npm run yayinla -- kullanıcı@sunucu
 * Yalnızca Git'teki dosyalar gider; `.env`, `storage` ve yedekler gitmez. Anahtar: ~/.ssh/gamejam_vps (DEPLOY_KEY ile değişir).
 */
const target = process.argv[2] ?? process.env.DEPLOY_TARGET;
if (!target || !/^[\w.-]+@[\w.-]+$/.test(target)) throw new Error("Kullanım: npm run yayinla -- kullanıcı@sunucu");
if (spawnSync("git", ["status", "--porcelain"], { encoding: "utf8" }).stdout.trim()) console.warn("Uyarı: kaydedilmemiş değişiklikler var, onlar gönderilmez.");

const remote = [
  "set -eu", "mkdir -p ~/projects/gamejam", "cd ~/projects/gamejam", "rm -rf kod.yeni", "mkdir kod.yeni", "tar -xf - -C kod.yeni",
  "rm -rf kod.eski", "if [ -d kod ]; then mv kod kod.eski; fi", "mv kod.yeni kod", "chmod +x kod/deploy/*.sh", "kod/deploy/ayar-uret.sh", "kod/deploy/guncelle.sh",
].join("\n");
// Windows'taki satır sonu ayarı arşive yansımasın.
const archive = spawn("git", ["-c", "core.autocrlf=false", "archive", "--format=tar", "HEAD"], { stdio: ["ignore", "pipe", "inherit"] });
const ssh = spawn("ssh", ["-i", process.env.DEPLOY_KEY ?? path.join(homedir(), ".ssh", "gamejam_vps"), "-o", "IdentitiesOnly=yes", "-o", "BatchMode=yes", target, remote], { stdio: ["pipe", "inherit", "inherit"] });
archive.stdout.pipe(ssh.stdin);
ssh.on("exit", (code) => { process.exitCode = code ?? 1; });
