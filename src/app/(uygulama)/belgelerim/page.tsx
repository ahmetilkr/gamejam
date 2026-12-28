import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { getDb } from "@/db/client";
import { parseIstanbul } from "@/lib/istanbul-time";
import { formatDate } from "@/lib/labels";
import { listOwnCertificates } from "@/modules/certificates/certificates";
import { requireActor } from "@/server/request";

export const metadata: Metadata = { title: "Belgelerim" };

export default async function OwnCertificatesPage() {
  const items = await listOwnCertificates(getDb(), await requireActor());
  return (
    <>
      <PageHeader title="Belgelerim">Katıldığın bütün etkinliklerin belgeleri.</PageHeader>
      {items.length === 0 ? <p className="panel">Henüz belgen yok. Belge düzenlenince bildirim alırsın.</p> : (
        <ul className="rows">
          {items.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">{c.content.title}</h2>
                <p>{c.content.body}</p>
                <p className="text-muted">{c.certificateNo}, {formatDate(parseIstanbul(c.content.issuedOn))}</p>
                {c.revokedAt && <p className="font-medium text-danger">İptal edildi: {c.revokeReason}</p>}
              </div>
              {!c.revokedAt && <div className="flex flex-wrap gap-3"><a className="button button-primary" href={`/api/belgeler/${c.id}`} download aria-label={`${c.content.eventName}, ${c.content.title} PDF indir`}>PDF indir</a><Link className="button button-quiet" href={`/belge/${c.verificationCode}`}>Doğrulama sayfası</Link></div>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
