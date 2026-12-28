import { cp } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { runPg } from "./pg-tools.mjs";

// Kullanım: npm run restore -- <yedek klasörü> <hedef veritabanı adı> <hedef dosya klasörü>
// Hedefteki tablolar silinip yedektekiler yazılır; bu yüzden hedef adı her seferinde açıkça yazılır.
const [folder, target, storage] = process.argv.slice(2);
const url = [process.env.DATABASE_URL, process.env.TEST_DATABASE_URL].find((u) => u && new URL(u).pathname === `/${target}`);
if (!folder || !storage || !url) throw new Error("Kullanım: npm run restore -- <yedek klasörü> <DATABASE_URL veya TEST_DATABASE_URL içindeki veritabanı adı> <hedef dosya klasörü>");
const dump = path.join(folder, "veritabani.dump");
if (!existsSync(dump)) throw new Error(`Yedek bulunamadı: ${dump}`);
if (existsSync(storage)) throw new Error("Hedef dosya klasörü zaten var. Üzerine yazılmaz; yeni bir ad ver.");
runPg("pg_restore", url, ["--clean", "--if-exists", "--no-owner", "--no-privileges", "--single-transaction", dump]);
if (existsSync(path.join(folder, "dosyalar"))) await cp(path.join(folder, "dosyalar"), storage, { recursive: true });
console.log(`Geri yüklendi: ${target}, dosyalar ${storage}`);
