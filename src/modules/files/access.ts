import { eq } from "drizzle-orm";
import type { Database } from "@/db/client";
import { files } from "@/db/schema";
import type { Actor } from "../auth/authorization";
import type { FilePurpose } from "./policies";

export type StoredFile = typeof files.$inferSelect;
/** Özel dosyayı kimin açabileceği. Kuralı olmayan amaçtaki özel dosya kimseye açılmaz. */
type Reader = (db: Database, actor: Actor | null, file: StoredFile) => Promise<boolean>;
const readers: Partial<Record<FilePurpose, Reader>> = {};

/** Dosya yoksa da yetki yoksa da `null` döner; çağıran ikisine aynı yanıtı verir. */
export async function findReadableFile(db: Database, actor: Actor | null, fileId: string) {
  const [file] = await db.select().from(files).where(eq(files.id, fileId));
  if (!file || file.scanStatus !== "clean") return null;
  if (file.visibility === "public") return file;
  return (await readers[file.purpose]?.(db, actor, file)) ? file : null;
}
