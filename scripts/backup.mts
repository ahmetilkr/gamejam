import { cp, mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { runPg } from "./pg-tools.mjs";

// Veritabanı ve yüklenen dosyaları tarihli klasöre kopyalar. Yedek kişisel veri içerir; repoya girmez, şifreli diskte saklanır.
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL tanımlı değil.");
const folder = path.join(process.env.BACKUP_DIR ?? "yedekler", new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-"));
await mkdir(folder, { recursive: true });
// Önce veritabanı, sonra dosyalar: yedekteki her kaydın dosyası da yedekte bulunur.
runPg("pg_dump", url, ["--format=custom", "--no-owner", "--no-privileges", "--file", path.join(folder, "veritabani.dump")]);
const storage = process.env.STORAGE_DIR ?? "./storage";
if (existsSync(storage)) await cp(storage, path.join(folder, "dosyalar"), { recursive: true, filter: (source) => path.basename(source) !== "tmp" });
await writeFile(path.join(folder, "bilgi.json"), `${JSON.stringify({ alindi: new Date().toISOString(), veritabani: new URL(url).pathname.slice(1) }, null, 2)}\n`);
console.log(`Yedek hazır: ${folder}`);
