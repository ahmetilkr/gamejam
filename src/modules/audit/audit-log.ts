import type { Database, Transaction } from "@/db/client";
import { auditLogs } from "@/db/schema";

type Entry = Pick<typeof auditLogs.$inferInsert, "actorId" | "eventId" | "targetId"> & {
  action: string;
  targetTable: string;
  /** Şifre, belirteç, e-posta veya telefon yazılmaz; satırlar sonradan silinemez. */
  changes?: Record<string, string | number | boolean | null | string[]>;
};

/** İşlemle aynı transaction'da çağrılır; işlem geri alınırsa kayıt da oluşmaz. */
export async function writeAudit(tx: Transaction | Database, entry: Entry) {
  await tx.insert(auditLogs).values(entry);
}
