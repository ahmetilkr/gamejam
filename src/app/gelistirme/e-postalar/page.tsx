import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { getDb } from "@/db/client";
import { formatDateTime } from "@/lib/labels";
import { listRecentEmails } from "@/modules/email/outbox";

export const metadata: Metadata = { title: "Yerel e-postalar", robots: { index: false } };

/**
 * Gönderim servisi seçilene kadar (00.5) bağlantıları görmek içindir. Giriş istemez; bu yüzden yalnızca
 * `next dev` altında vardır ve `npm run dev` sunucuyu yalnızca bu bilgisayara açar.
 */
export default async function LocalEmailsPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  const emails = await listRecentEmails(getDb());
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-10">
      <PageHeader title="Yerel e-postalar">Kuyruktaki son 20 ileti. Bu sayfa yalnızca geliştirme sunucusunda açılır.</PageHeader>
      {emails.length === 0 && <p className="panel">Kuyrukta e-posta yok.</p>}
      <ul className="rows">
        {emails.map((email) => {
          const link = /https?:\/\/\S+/.exec(email.body)?.[0];
          return (
            <li key={email.id}>
              <h2 className="font-semibold">{email.subject}</h2>
              <p className="text-muted">{email.recipient}, {formatDateTime(email.createdAt)}</p>
              <p className="my-2 whitespace-pre-line">{link ? email.body.replace(link, "").trim() : email.body}</p>
              {link && <a href={link} className="link">Bağlantıyı aç</a>}
            </li>
          );
        })}
      </ul>
    </main>
  );
}
