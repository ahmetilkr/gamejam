import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { ColorSchemePicker } from "@/components/color-scheme-picker";
import { ActionForm, Field, SubmitButton } from "@/components/form";
import { readWalker, WALKER_COOKIE } from "@/components/street/walker";
import { WalkerRow } from "@/components/street/walker-row";
import { getDb } from "@/db/client";
import { COLOR_SCHEME_COOKIE, readColorScheme } from "@/lib/color-scheme";
import { getOwnProfile } from "@/modules/users/profile";
import { requireActor } from "@/server/request";
import { updateProfileAction } from "../actions";

export const metadata: Metadata = { title: "Profil" };

export default async function ProfilePage() {
  const actor = await requireActor();
  const [profile, store] = await Promise.all([getOwnProfile(getDb(), actor), cookies()]);
  return (
    <>
      <WalkerRow name={profile.fullName} initial={readWalker(store.get(WALKER_COOKIE)?.value, actor.userId)} />
      <div className="grid gap-x-16 gap-y-12 lg:grid-cols-[3fr_2fr]">
        <section className="grid content-start gap-5" aria-labelledby="bilgilerin">
          <h2 id="bilgilerin">Bilgilerin</h2>
          <p className="break-words text-muted">Giriş e-postan: {profile.email}</p>
          <ActionForm action={updateProfileAction}>
            <Field label="Ad soyad" name="fullName" defaultValue={profile.fullName} autoComplete="name" required />
            <Field label="Telefon" name="phone" type="tel" defaultValue={profile.phone ?? ""} autoComplete="tel" hint="İsteğe bağlı." />
            <SubmitButton pendingText="Kaydediliyor…">Kaydet</SubmitButton>
          </ActionForm>
        </section>
        <section className="grid content-start gap-5" aria-labelledby="ayarlar">
          <h2 id="ayarlar">Ayarlar</h2>
          <ColorSchemePicker current={readColorScheme(store.get(COLOR_SCHEME_COOKIE)?.value)} />
          <h3 className="mt-3">Güvenlik</h3>
          <div className="flex flex-wrap gap-3">
            <Link href="/sifre-degistir" className="button button-quiet">Şifre değiştir</Link>
            <Link href="/profil/iki-asamali" className="button button-quiet">İki aşamalı giriş</Link>
            <Link href="/profil/oturumlar" className="button button-quiet">Açık oturumlar</Link>
          </div>
        </section>
      </div>
    </>
  );
}
