import { createHmac, timingSafeEqual } from "node:crypto";
import { PassThrough, Readable } from "node:stream";
import yauzl from "yauzl";
import { AppError } from "@/lib/errors";
import { inspectArchive } from "../files/archive";
import type { FileStorage } from "../files/storage";

const MB = 1024 * 1024;
export const HTML5_LIMITS = { maxEntries: 5000, maxTotalBytes: 600 * MB };
const LINK_HOURS = 6;

/** index.html kökte veya tek bir üst klasörün içinde olmalıdır. Dönen değer o klasördür. */
export async function findHtml5Root(path: string) {
  const { names } = await inspectArchive(path, HTML5_LIMITS);
  const files = names.filter((n) => !n.endsWith("/") && !n.startsWith("__MACOSX/"));
  if (files.includes("index.html")) return "";
  const tops = new Set(files.map((n) => n.split("/")[0]));
  const [top] = tops;
  if (tops.size === 1 && files.includes(`${top}/index.html`)) return `${top}/`;
  throw new AppError("FILE_REJECTED", "Tarayıcıda oynanacak arşivin kökünde index.html olmalı.");
}

const sign = (secret: string, versionId: string, expires: number) => createHmac("sha256", secret).update(`${versionId}.${expires}`).digest("base64url");
/** Kısa süreli, imzalı oyun adresi. Yetki, adres üretilmeden önce denetlenir. */
export function createPlayUrl(baseUrl: string, secret: string, versionId: string) {
  const expires = Math.floor(Date.now() / 1000) + LINK_HOURS * 3600;
  return new URL(`/${versionId}/${expires}.${sign(secret, versionId, expires)}/index.html`, baseUrl).toString();
}
export function isPlayUrlValid(secret: string, versionId: string, ticket: string) {
  const [expires, signature] = ticket.split(".");
  if (!/^\d{10}$/.test(expires) || !signature || Number(expires) * 1000 < Date.now()) return false;
  const expected = Buffer.from(sign(secret, versionId, Number(expires)));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** Depodaki dosyayı parça parça okur; bulut depoya geçince de aynı çalışır. */
class StorageReader extends yauzl.RandomAccessReader {
  constructor(private readonly storage: FileStorage, private readonly key: string) { super(); }
  _readStreamForRange(start: number, end: number) {
    const output = new PassThrough();
    const input = this.storage.stream(this.key, { start, end: end - 1 }) as Readable;
    input.on("error", (error) => output.destroy(error));
    output.on("close", () => input.destroy());
    return input.pipe(output);
  }
}
type Archive = { zip: yauzl.ZipFile; entries: Map<string, yauzl.Entry> };

function openArchive(storage: FileStorage, key: string, size: number): Promise<Archive> {
  return new Promise((resolve, reject) => {
    yauzl.fromRandomAccessReader(new StorageReader(storage, key), size, { lazyEntries: true, autoClose: false }, (error, zip) => {
      if (error || !zip) return reject(error ?? new Error("Arşiv açılamadı"));
      const entries = new Map<string, yauzl.Entry>();
      zip.on("entry", (entry: yauzl.Entry) => { entries.set(entry.fileName, entry); zip.readEntry(); });
      zip.on("end", () => resolve({ zip, entries }));
      zip.on("error", reject);
      zip.readEntry();
    });
  });
}

/** Oyun dosyaları diske açılmaz, istendikçe arşivin içinden okunur; böylece "zip slip" söz konusu olmaz. */
export function createGameReader(storage: FileStorage, capacity = 20) {
  const cache = new Map<string, Promise<Archive>>();
  return async function read(file: { storageKey: string; sizeBytes: number }, name: string) {
    let archive = cache.get(file.storageKey);
    if (archive) cache.delete(file.storageKey);
    else archive = openArchive(storage, file.storageKey, file.sizeBytes);
    cache.set(file.storageKey, archive);
    archive.catch(() => cache.delete(file.storageKey));
    if (cache.size > capacity) cache.delete(cache.keys().next().value!);
    const { zip, entries } = await archive;
    const entry = entries.get(name);
    if (!entry || name.endsWith("/")) return null;
    const stream = await new Promise<Readable>((resolve, reject) => zip.openReadStream(entry, (error, s) => (error || !s ? reject(error) : resolve(s))));
    return { stream, size: entry.uncompressedSize };
  };
}
