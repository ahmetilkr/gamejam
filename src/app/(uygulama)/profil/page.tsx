import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { ColorSchemePicker } from "@/components/color-scheme-picker";
import { ActionForm, Field, SubmitButton } from "@/components/form";
import { PageHeader } from "@/components/page-header";
import { getDb } from "@/db/client";
import { COLOR_SCHEME_COOKIE, readColorScheme } from "@/lib/color-scheme";
import { getOwnProfile } from "@/modules/users/profile";
import { requireActor } from "@/server/request";
import { updateProfileAction } from "../actions";

export const metadata: Metadata = { title: "Profil" };

export default async function ProfilePage() {
  const profile = await getOwnProfile(getDb(), await requireActor());
  return (
    <div className="max-w-xl">
      <PageHeader title="Profil">Giriş e-postan: {profile.email}</PageHeader>
      <ActionForm action={updateProfileAction}>
        <Field label="Ad soyad" name="fullName" defaultValue={profile.fullName} autoComplete="name" required />
        <Field label="Telefon" name="phone" type="tel" defaultValue={profile.phone ?? ""} autoComplete="tel" hint="İsteğe bağlı." />
        <SubmitButton pendingText="Kaydediliyor…">Kaydet</SubmitButton>
      </ActionForm>
      <h2 className="mt-12 mb-3 text-xl font-semibold">Görünüm</h2>
      <ColorSchemePicker current={readColorScheme((await cookies()).get(COLOR_SCHEME_COOKIE)?.value)} />
      <h2 className="mt-12 mb-3 text-xl font-semibold">Güvenlik</h2>
      <div className="flex flex-wrap gap-3">
        <Link href="/sifre-degistir" className="button button-quiet">Şifre değiştir</Link>
        <Link href="/profil/iki-asamali" className="button button-quiet">İki aşamalı giriş</Link>
        <Link href="/profil/oturumlar" className="button button-quiet">Açık oturumlar</Link>
      </div>
    </div>
  );
}
