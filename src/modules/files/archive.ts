import yauzl from "yauzl";
import { AppError } from "@/lib/errors";

export type ArchiveLimits = { maxEntries: number; maxTotalBytes: number };
const MB = 1024 * 1024;
export const DEFAULT_ARCHIVE_LIMITS: ArchiveLimits = { maxEntries: 5000, maxTotalBytes: 1024 * MB };
const MAX_RATIO = 200;
const SYMLINK = 0o120000;
const reject = (message: string) => new AppError("FILE_REJECTED", message);

/**
 * Arşivi açmadan içindekiler listesini denetler: klasör dışına çıkan yol, sembolik bağlantı, şifreli dosya,
 * aşırı büyüyen içerik ("zip bombası") ve çok sayıda dosya reddedilir. Dosyaların içine bakılmaz; antivirüs değildir.
 */
export function inspectArchive(path: string, limits = DEFAULT_ARCHIVE_LIMITS): Promise<{ names: string[]; totalBytes: number }> {
  return new Promise((resolve, fail) => {
    yauzl.open(path, { lazyEntries: true, strictFileNames: false }, (openError, zip) => {
      if (openError || !zip) return fail(reject("Arşiv açılamadı. Dosya bozuk olabilir."));
      const stop = (message: string) => { zip.close(); fail(reject(message)); };
      const names: string[] = [];
      let totalBytes = 0;
      zip.on("error", () => stop("Arşiv bozuk veya güvenli olmayan bir dosya yolu içeriyor."));
      zip.on("entry", (entry: yauzl.Entry) => {
        if (entry.isEncrypted()) return stop("Şifreli arşiv kabul edilmiyor.");
        if (((entry.externalFileAttributes >>> 16) & 0o170000) === SYMLINK) return stop("Arşivde sembolik bağlantı var, kabul edilmiyor.");
        names.push(entry.fileName);
        totalBytes += entry.uncompressedSize;
        if (names.length > limits.maxEntries) return stop(`Arşivde en fazla ${limits.maxEntries} dosya olabilir.`);
        if (totalBytes > limits.maxTotalBytes) return stop(`Arşiv açılınca en fazla ${limits.maxTotalBytes / MB} MB olabilir.`);
        if (entry.uncompressedSize > 10 * MB && entry.uncompressedSize / Math.max(1, entry.compressedSize) > MAX_RATIO) return stop("Arşivin sıkıştırma oranı olağan dışı, kabul edilmiyor.");
        zip.readEntry();
      });
      zip.on("end", () => resolve({ names, totalBytes }));
      zip.readEntry();
    });
  });
}

/** Ders materyali ve kaynak kodunda çalıştırılabilir dosyaya gerek yoktur. */
export async function assertPassiveArchive(path: string) {
  const { names } = await inspectArchive(path);
  const program = names.find((name) => /\.(exe|msi|scr|com|lnk|vbs)$/i.test(name));
  if (program) throw reject(`Arşivde çalıştırılabilir dosya var: ${program.slice(-80)}`);
  if (names.some((name) => /vbaProject\.bin$/i.test(name))) throw reject("Makro içeren Office dosyası kabul edilmiyor.");
}
