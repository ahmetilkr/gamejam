import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm, Field, SubmitButton } from "@/components/form";
import { CabinetPlate } from "@/components/login/login-cabinet";
import { PageHeader } from "@/components/page-header";
import { getDb } from "@/db/client";
import { isChallengeOpen } from "@/modules/auth/login";
import { readChallengeToken } from "@/server/request";
import { verifyCodeAction } from "../../actions";

export const metadata: Metadata = { title: "Doğrulama kodu" };

export default async function CodePage() {
  const challenge = await readChallengeToken();
  if (!challenge || !(await isChallengeOpen(getDb(), challenge))) redirect("/giris?durum=sure-doldu");
  return (
    <>
      <PageHeader title="Doğrulama kodu">Şifren doğru. Şimdi telefonundaki doğrulama uygulamasında görünen kodu yaz.</PageHeader>
      <ActionForm action={verifyCodeAction}>
        <Field label="6 haneli kod" name="code" inputMode="numeric" autoComplete="one-time-code" required autoFocus maxLength={10} />
        <SubmitButton pendingText="Denetleniyor…">Giriş yap</SubmitButton>
      </ActionForm>
      <details className="mt-3">
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-accent">Telefonun yanında değil mi?</summary>
        <div className="mt-3">
          <ActionForm action={verifyCodeAction}>
            <Field label="Kurtarma kodu" name="code" autoComplete="off" autoCapitalize="characters" spellCheck={false} required maxLength={40}
              hint="Kurulumda sakladığın kodlardan biri. Her kod bir kez kullanılır." />
            <SubmitButton pendingText="Denetleniyor…">Kurtarma koduyla gir</SubmitButton>
          </ActionForm>
          <p className="mt-4 text-muted">Kurtarma kodların da yoksa sistem yöneticisinden iki aşamalı girişini sıfırlamasını iste.</p>
        </div>
      </details>
      <CabinetPlate><Link href="/giris" className="link">Başka hesapla giriş yap</Link></CabinetPlate>
    </>
  );
}
