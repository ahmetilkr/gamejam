import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Field, SubmitButton } from "@/components/form";
import { PageHeader } from "@/components/page-header";
import { getDb } from "@/db/client";
import { isAccountLinkUsable } from "@/modules/auth/account-links";
import { PASSWORD_MIN_LENGTH } from "@/modules/auth/config";
import { setPasswordAction } from "../actions";

export const metadata: Metadata = { title: "Şifre belirle", robots: { index: false } };

/** Etkinleştirme ve sıfırlama bağlantıları buraya gelir. Sayfayı açmak bağlantıyı harcamaz. */
export default async function SetPasswordPage({ searchParams }: PageProps<"/sifre-belirle">) {
  const { token } = await searchParams;
  if (typeof token !== "string" || !(await isAccountLinkUsable(getDb(), token))) {
    return (
      <>
        <PageHeader title="Bağlantı geçersiz">
          Bağlantının süresi dolmuş veya daha önce kullanılmış olabilir.
        </PageHeader>
        <Link href="/sifremi-unuttum" className="button button-primary">Yeni bağlantı iste</Link>
      </>
    );
  }
  return (
    <>
      <PageHeader title="Şifreni belirle" />
      <ActionForm action={setPasswordAction}>
        <input type="hidden" name="token" value={token} />
        <Field label="Yeni şifre" name="password" type="password" autoComplete="new-password" required
          hint={`En az ${PASSWORD_MIN_LENGTH} karakter. Birkaç ilgisiz kelimeden oluşan bir cümle yeterli.`} />
        <Field label="Yeni şifre (tekrar)" name="passwordRepeat" type="password" autoComplete="new-password" required />
        <SubmitButton pendingText="Kaydediliyor…">Şifreyi kaydet</SubmitButton>
      </ActionForm>
    </>
  );
}
