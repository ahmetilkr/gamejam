import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { CertificateShelf } from "@/components/street/certificate-shelf";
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
        <CertificateShelf items={items.map(({ id, type, content, certificateNo, verificationCode, revokedAt, revokeReason }) => ({
          id, type, title: content.title, body: content.body, eventName: content.eventName, number: certificateNo,
          date: formatDate(parseIstanbul(content.issuedOn)), verifyPath: `/belge/${verificationCode}`, revokeReason: revokedAt && (revokeReason ?? ""),
        }))} />
      )}
    </>
  );
}
