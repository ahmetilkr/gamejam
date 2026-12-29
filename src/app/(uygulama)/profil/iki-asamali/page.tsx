import type { Metadata } from "next";
import Link from "next/link";
import QRCode from "qrcode";
import { ActionForm, Field, SubmitButton } from "@/components/form";
import { PageHeader } from "@/components/page-header";
import { getDb } from "@/db/client";
import { getEnv } from "@/env";
import { getTwoFactorState } from "@/modules/auth/two-factor";
import { requireActor } from "@/server/request";
import { confirmTwoFactorAction, disableTwoFactorAction, renewRecoveryCodesAction, startTwoFactorAction } from "../../actions";
import { RecoveryCodesForm } from "./recovery-codes-form";

export const metadata: Metadata = { title: "İki aşamalı giriş" };

const PasswordField = () => <Field label="Şifren" name="password" type="password" autoComplete="current-password" required />;
const CodeField = ({ hint }: { hint?: string }) => (
  <Field label="Kod" name="code" autoComplete="one-time-code" required maxLength={40} hint={hint} />
);

export default async function TwoFactorPage() {
  const actor = await requireActor({ allowTwoFactorSetup: true });
  const state = await getTwoFactorState(getDb(), actor, getEnv().TWO_FACTOR_KEY);
  const qr = state.status === "pending" && `data:image/svg+xml;base64,${Buffer.from(await QRCode.toString(state.uri, { type: "svg", errorCorrectionLevel: "M", margin: 2 })).toString("base64")}`;
  return (
    <div className="max-w-xl">
      <PageHeader title="İki aşamalı giriş">
        Açıkken şifrenden sonra telefonundaki uygulamanın ürettiği kod da sorulur. Şifreni bilen biri tek başına giremez.
      </PageHeader>
      {actor.mustEnableTwoFactor && state.status !== "enabled" && (
        <p className="notice mb-6">Yönetici ve organizatör hesaplarında iki aşamalı giriş zorunlu. Devam etmek için aç.</p>
      )}

      {state.status === "off" && (
        <>
          <p className="mb-6">Önce telefonuna bir doğrulama uygulaması kur: Google Authenticator, Microsoft Authenticator veya benzeri.</p>
          <ActionForm action={startTwoFactorAction}>
            <PasswordField />
            <SubmitButton pendingText="Hazırlanıyor…">Kurulumu başlat</SubmitButton>
          </ActionForm>
        </>
      )}

      {/* Kurulum formu etkinleşme sırasında yerinde kalmalı; kurtarma kodlarını o gösterir. */}
      {state.status === "pending" && (
        <RecoveryCodesForm key="setup" action={confirmTwoFactorAction}>
          <div>
            <h2 className="mb-2 text-xl font-semibold">Uygulamana ekle</h2>
            <p className="mb-4">Doğrulama uygulamasında hesap ekle seçeneğini aç ve bu kareyi okut.</p>
            {/* eslint-disable-next-line @next/next/no-img-element -- sunucuda üretilen SVG, iyileştirilecek dosya yok */}
            <img src={qr as string} alt="Doğrulama uygulamasıyla okutulacak QR kod" width={220} height={220} className="rounded" />
            <p className="mt-4">Okutamıyorsan şu anahtarı elle yaz:</p>
            <p className="mt-1 font-mono break-all" data-testid="totp-secret">{state.secret.match(/.{1,4}/g)!.join(" ")}</p>
          </div>
          <CodeField hint="Uygulamada görünen 6 haneli kod. Kurulum 15 dakika açık kalır." />
          <SubmitButton pendingText="Denetleniyor…">Kodu doğrula ve aç</SubmitButton>
        </RecoveryCodesForm>
      )}

      {state.status === "enabled" && (
        <>
          <p className="notice notice-success mb-8">İki aşamalı giriş açık. Kullanılmamış {state.recoveryCodesLeft} kurtarma kodun var.</p>
          <h2 className="mb-2 text-xl font-semibold">Kurtarma kodlarını yenile</h2>
          <p className="mb-4 text-muted">Eski kodların hepsi geçersiz olur.</p>
          <RecoveryCodesForm key="renew" action={renewRecoveryCodesAction}>
            <PasswordField />
            <CodeField hint="Uygulamadaki kod veya bir kurtarma kodu." />
            <SubmitButton variant="quiet">Yeni kodlar üret</SubmitButton>
          </RecoveryCodesForm>
          <h2 className="mt-12 mb-2 text-xl font-semibold">Kapat</h2>
          <p className="mb-4 text-muted">Telefon değiştiriyorsan önce kapat, sonra yeni telefonla baştan kur.</p>
          <ActionForm action={disableTwoFactorAction}>
            <PasswordField />
            <CodeField hint="Uygulamadaki kod veya bir kurtarma kodu." />
            <SubmitButton variant="danger">İki aşamalı girişi kapat</SubmitButton>
          </ActionForm>
        </>
      )}
      <p className="mt-10"><Link href="/profil" className="link">Profile dön</Link></p>
    </div>
  );
}
