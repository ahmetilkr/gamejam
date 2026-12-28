import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/form";
import { PageHeader } from "@/components/page-header";
import { getDb } from "@/db/client";
import { can } from "@/modules/auth/authorization";
import { getTwoFactorPolicy } from "@/modules/auth/two-factor";
import { requireActorWho } from "@/server/request";
import { setTwoFactorPolicyAction } from "../../actions";

export const metadata: Metadata = { title: "Güvenlik ayarları" };

export default async function SecuritySettingsPage() {
  const actor = await requireActorWho((a) => can(a, "users.manage"));
  const { isRequired, missing } = await getTwoFactorPolicy(getDb(), actor);
  const canRequire = !missing.some((person) => person.id === actor.userId);
  return (
    <div className="max-w-2xl">
      <PageHeader title="Güvenlik ayarları">Buradaki ayarlar bütün etkinlikler için geçerlidir.</PageHeader>
      <h2 className="mb-2 text-xl font-semibold">Yönetici ve organizatörlerde iki aşamalı giriş</h2>
      <p className="mb-4">
        {isRequired
          ? "Zorunlu. Açmamış olan yönetici ve organizatörler, açana kadar başka sayfaya geçemez."
          : "İsteğe bağlı. Zorunlu yaparsan açmamış olanlar ilk girişlerinde kurulum sayfasına yönlendirilir."}
      </p>
      {!isRequired && !canRequire && (
        <p className="notice mb-4">Zorunlu yapmadan önce <Link href="/profil/iki-asamali" className="link">kendi hesabında aç</Link>.</p>
      )}
      <ActionForm action={setTwoFactorPolicyAction}>
        <input type="hidden" name="required" value={isRequired ? "no" : "yes"} />
        <div><SubmitButton variant={isRequired ? "quiet" : "primary"}>{isRequired ? "Zorunluluğu kaldır" : "Zorunlu yap"}</SubmitButton></div>
      </ActionForm>
      <h2 className="mt-12 mb-2 text-xl font-semibold">Henüz açmayanlar</h2>
      {missing.length
        ? <ul className="rows">{missing.map((person) => <li key={person.id}>{person.fullName}</li>)}</ul>
        : <p className="text-muted">Bütün yönetici ve organizatörler açmış.</p>}
    </div>
  );
}
