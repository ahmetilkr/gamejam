import { eq } from "drizzle-orm";
import type { Database } from "@/db/client";
import { applications, files } from "@/db/schema";
import { writeAudit } from "../audit/audit-log";
import { can, type Actor } from "../auth/authorization";
import type { FilePurpose } from "./policies";

export type StoredFile = typeof files.$inferSelect;
/** Özel dosyayı kimin açabileceği. Kuralı olmayan amaçtaki özel dosya kimseye açılmaz. */
type Reader = (db: Database, actor: Actor | null, file: StoredFile) => Promise<boolean>;
const readers: Partial<Record<FilePurpose, Reader>> = {
  /** Transkripti yalnızca etkinliğin organizatörleri ve başvurunun sahibi açar; organizatörün açışı kaydedilir. */
  transcript: async (db, actor, file) => {
    if (!actor || actor.mustChangePassword) return false;
    const [application] = await db.select().from(applications).where(eq(applications.transcriptFileId, file.id));
    if (!application) return false;
    if (can(actor, "applications.review", { eventId: application.eventId })) {
      await writeAudit(db, { actorId: actor.userId, eventId: application.eventId, action: "transcript.viewed", targetTable: "applications", targetId: application.id });
      return true;
    }
    return application.emailVerifiedAt !== null && application.email.toLowerCase() === actor.email.toLowerCase();
  },
};

/** Dosya yoksa da yetki yoksa da `null` döner; çağıran ikisine aynı yanıtı verir. */
export async function findReadableFile(db: Database, actor: Actor | null, fileId: string) {
  const [file] = await db.select().from(files).where(eq(files.id, fileId));
  if (!file || file.scanStatus !== "clean") return null;
  if (file.visibility === "public") return file;
  return (await readers[file.purpose]?.(db, actor, file)) ? file : null;
}
