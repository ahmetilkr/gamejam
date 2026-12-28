import type { Metadata } from "next";
import Link from "next/link";
import { PublicHeader } from "@/components/public-header";
import { getDb } from "@/db/client";
import { parseIstanbul } from "@/lib/istanbul-time";
import { formatDate } from "@/lib/labels";
import { verifyCertificate } from "@/modules/certificates/certificates";

export const metadata: Metadata = { title: "Belge doğrulama", robots: { index: false } };

export default async function VerificationPage({ params }: PageProps<"/belge/[code]">) {
  const code = decodeURIComponent((await params).code).slice(0, 100);
  const result = await verifyCertificate(getDb(), code);
  return (
    <>
      <PublicHeader />
      <main className="mx-auto w-full max-w-2xl px-5 py-14">
        <h1 className={`mb-6 text-4xl font-bold tracking-tight ${result?.isValid ? "text-accent" : "text-danger"}`}>{result ? result.isValid ? "Belge geçerli" : "Belge iptal edilmiş" : "Belge bulunamadı"}</h1>
        {result ? (
          <dl className="panel grid gap-4 sm:grid-cols-[10rem_1fr]">
            {[["Ad soyad", result.fullName], ["Belge", result.title], ["Etkinlik", result.eventName], ["Metin", result.body], ["Belge no", result.certificateNo], ["Düzenlenme", formatDate(parseIstanbul(result.issuedOn))], ...(result.revokedAt ? [["İptal", formatDate(result.revokedAt)]] : [])]
              .map(([label, value]) => <div key={label} className="contents"><dt className="text-muted">{label}</dt><dd className="font-medium">{value}</dd></div>)}
          </dl>
        ) : <p>Bu numarayla düzenlenmiş bir belge yok. Numarayı kontrol et.</p>}
        <p className="mt-6"><Link href="/belge" className="link">Başka belge doğrula</Link></p>
      </main>
    </>
  );
}
