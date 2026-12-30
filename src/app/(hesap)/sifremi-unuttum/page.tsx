import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Field, SubmitButton } from "@/components/form";
import { CabinetPlate } from "@/components/login/login-cabinet";
import { PageHeader } from "@/components/page-header";
import { forgotPasswordAction } from "../actions";

export const metadata: Metadata = { title: "Şifremi unuttum" };

export default function ForgotPasswordPage() {
  return (
    <>
      <PageHeader title="Şifremi unuttum">E-postanı yaz, yeni şifre belirlemen için bir bağlantı gönderelim.</PageHeader>
      <ActionForm action={forgotPasswordAction} keepMessage>
        <Field label="E-posta" name="email" type="email" autoComplete="username" required />
        <SubmitButton pendingText="Gönderiliyor…">Bağlantı gönder</SubmitButton>
      </ActionForm>
      <CabinetPlate><Link href="/giris" className="link">Girişe dön</Link></CabinetPlate>
    </>
  );
}
