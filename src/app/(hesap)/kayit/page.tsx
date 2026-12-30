import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, CheckboxField, Field, SubmitButton } from "@/components/form";
import { CabinetPlate } from "@/components/login/login-cabinet";
import { PageHeader } from "@/components/page-header";
import { signUpAction } from "../actions";

export const metadata: Metadata = { title: "Hesap aç" };

export default function SignUpPage() {
  return (
    <>
      <PageHeader title="Hesap aç">Bu hesap halk oylamasında oy vermek içindir. Etkinliğe katılmak istiyorsan etkinlik sayfasından başvur.</PageHeader>
      <ActionForm action={signUpAction} keepMessage>
        <Field label="Ad soyad" name="fullName" autoComplete="name" required minLength={3} maxLength={100} />
        <Field label="E-posta" name="email" type="email" autoComplete="email" required hint="Şifreni belirlemen için bir bağlantı göndereceğiz." />
        <CheckboxField label={<><Link href="/aydinlatma-metni" className="link" target="_blank">Aydınlatma metnini</Link> okudum</>} name="notice" required />
        <SubmitButton pendingText="Gönderiliyor…">Hesap aç</SubmitButton>
      </ActionForm>
      <CabinetPlate><Link href="/giris" className="link">Hesabım var, giriş yap</Link></CabinetPlate>
    </>
  );
}
