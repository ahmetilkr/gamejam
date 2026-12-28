import sharp from "sharp";
import type { StoredFile } from "./access";
import type { FileStorage } from "./storage";

export const IMAGE_WIDTHS = [320, 640, 1280] as const;

export const variantKey = (storageKey: string, width: number) => `variants/${width}/${storageKey}`;

/** İstenen genişlikteki kopyayı ilk istekte üretir ve saklar. Yalnızca listedeki genişlikler kabul edilir. */
export async function readImageVariant(storage: FileStorage, file: StoredFile, width: (typeof IMAGE_WIDTHS)[number]) {
  const key = variantKey(file.storageKey, width);
  if (await storage.exists(key)) return storage.read(key);
  const resized = await sharp(await storage.read(file.storageKey))
    .resize({ width, withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
  await storage.putBuffer(key, resized);
  return resized;
}
