import type { Metadata } from "next";
import { ActionForm, Field, SubmitButton } from "@/components/form";
import { PageHeader } from "@/components/page-header";
import { PASSWORD_MIN_LENGTH } from "@/modules/auth/config";
import { requireActor } from "@/server/request";
import { changePasswordAction } from "../actions";

export const metadata: Metadata = { title: "Şifre değiştir" };

export default async function ChangePasswordPage() {
  const { mustChangePassword } = await requireActor({ allowPasswordChange: true });
  return (
    <div className="max-w-xl">
      <PageHeader title="Şifre değiştir">
        {mustChangePassword
          ? "Geçici şifreyle giriş yaptın. Devam etmek için kendi şifreni belirle."
          : "Değiştirince diğer cihazlardaki oturumların kapanır."}
      </PageHeader>
      <ActionForm action={changePasswordAction} clearOnSuccess>
        <Field label="Mevcut şifre" name="currentPassword" type="password" autoComplete="current-password" required />
        <Field label="Yeni şifre" name="newPassword" type="password" autoComplete="new-password" required
          hint={`En az ${PASSWORD_MIN_LENGTH} karakter. Birkaç ilgisiz kelimeden oluşan bir cümle yeterli.`} />
        <Field label="Yeni şifre (tekrar)" name="newPasswordRepeat" type="password" autoComplete="new-password" required />
        <SubmitButton pendingText="Değiştiriliyor…">Şifreyi değiştir</SubmitButton>
      </ActionForm>
    </div>
  );
}
