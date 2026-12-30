import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm, Field, SubmitButton } from "@/components/form";
import { CabinetPlate } from "@/components/login/login-cabinet";
import { PageHeader } from "@/components/page-header";
import { getActor } from "@/server/request";
import { loginAction } from "../actions";

export const metadata: Metadata = { title: "Giriş" };

export default async function LoginPage({ searchParams }: PageProps<"/giris">) {
  if (await getActor()) redirect("/panel");
  const { durum } = await searchParams;
  return (
    <>
      <PageHeader title="Giriş yap" />
      {durum === "sifre-belirlendi" && (
        <p role="status" className="notice notice-success mb-5">Şifren belirlendi. Yeni şifrenle giriş yap.</p>
      )}
      {durum === "sure-doldu" && <p role="status" className="notice mb-5">Giriş süren doldu. Şifrenle yeniden giriş yap.</p>}
      <ActionForm action={loginAction}>
        <Field label="E-posta" name="email" type="email" autoComplete="username" required />
        <Field label="Şifre" name="password" type="password" autoComplete="current-password" required canReveal />
        <SubmitButton pendingText="Giriş yapılıyor…">Giriş yap</SubmitButton>
      </ActionForm>
      <p className="mt-3"><Link href="/sifremi-unuttum" className="link">Şifremi unuttum</Link></p>
      <CabinetPlate>Oylamaya katılmak için <Link href="/kayit" className="link">hesap aç</Link></CabinetPlate>
    </>
  );
}
