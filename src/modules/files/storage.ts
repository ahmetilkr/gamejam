import { createReadStream } from "node:fs";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { getEnv } from "@/env";

/** Dosyaların durduğu yer. Bulut depolamaya geçmek için yalnızca bu arayüzün yeni bir uygulaması yazılır. */
export interface FileStorage {
  /** Yerel geçici dosyayı kalıcı anahtara taşır. */
  putFile(key: string, temporaryPath: string): Promise<void>;
  putBuffer(key: string, data: Uint8Array): Promise<void>;
  /** Arşiv denetimi gibi dosya yolu isteyen işler için; bulut depoda dosya önce geçici klasöre indirilir. */
  localPath(key: string): Promise<string>;
  read(key: string): Promise<Buffer>;
  /** Bitiş dahildir; verilmezse dosyanın tamamı okunur. */
  stream(key: string, range?: { start: number; end: number }): NodeJS.ReadableStream;
  exists(key: string): Promise<boolean>;
  remove(key: string): Promise<void>;
  /** Yükleme sürerken yazılacak geçici yol. */
  temporaryPath(name: string): Promise<string>;
}

export function createLocalStorage(root: string): FileStorage {
  const base = path.resolve(/* turbopackIgnore: true */ root);
  /** Anahtarı sunucu üretir; yine de klasör dışına çıkan anahtar reddedilir. */
  const locate = (key: string) => {
    const full = path.resolve(base, key);
    if (!full.startsWith(base + path.sep)) throw new Error("Geçersiz depolama anahtarı");
    return full;
  };
  const prepare = async (key: string) => {
    const full = locate(key);
    await mkdir(path.dirname(full), { recursive: true });
    return full;
  };
  return {
    putFile: async (key, temporaryPath) => rename(temporaryPath, await prepare(key)),
    putBuffer: async (key, data) => writeFile(await prepare(key), data),
    localPath: async (key) => locate(key),
    read: (key) => readFile(locate(key)),
    stream: (key, range) => createReadStream(locate(key), range),
    exists: (key) => stat(locate(key)).then(() => true, () => false),
    remove: (key) => rm(locate(key), { force: true, recursive: true }),
    temporaryPath: (name) => prepare(`tmp/${name}`),
  };
}

let storage: FileStorage | undefined;
export const getStorage = () => (storage ??= createLocalStorage(getEnv().STORAGE_DIR));
