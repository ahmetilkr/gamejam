import type { Metadata } from "next";
import { ActionForm, SubmitButton } from "@/components/form";
import { PageHeader } from "@/components/page-header";
import { readParams } from "@/lib/search-params";
import { openLinkAction } from "../actions";

export const metadata: Metadata = { title: "Başvurumu aç", robots: { index: false } };

/** Doğrulama düğmeyle yapılır; e-posta güvenlik tarayıcısının bağlantıyı açması başvuruyu doğrulamaz. */
export default async function OpenApplicationPage({ searchParams }: PageProps<"/basvurum/ac">) {
  const token = readParams(await searchParams).text("token");
  return (
    <>
      <PageHeader title="Başvurumu aç">E-postanı doğrulamak ve başvurunu görmek için devam et.</PageHeader>
      <ActionForm action={openLinkAction}>
        <input type="hidden" name="token" value={token} />
        <SubmitButton pendingText="Açılıyor…">Doğrula ve aç</SubmitButton>
      </ActionForm>
    </>
  );
}
