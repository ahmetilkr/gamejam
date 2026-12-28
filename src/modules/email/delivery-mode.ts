import { sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { systemSettings } from "@/db/schema";

/**
 * Gerçek gönderimin açıldığı anı saklar. Çalışan süreç her açılışta çağırır: ilk SMTP'li açılış o anı yazar, sonraki
 * açılışlar korur, klasöre dönülünce silinir. Böylece klasör döneminden kalan iletiler gerçek adreslere gitmez.
 */
export async function recordDeliveryMode(db: Database, isSmtp: boolean) {
  const [row] = await db.insert(systemSettings).values({ realEmailSince: isSmtp ? sql`now()` : null })
    .onConflictDoUpdate({
      target: systemSettings.id, set: { realEmailSince: isSmtp ? sql`coalesce(${systemSettings.realEmailSince}, now())` : null },
    }).returning({ realEmailSince: systemSettings.realEmailSince });
  return row.realEmailSince;
}
