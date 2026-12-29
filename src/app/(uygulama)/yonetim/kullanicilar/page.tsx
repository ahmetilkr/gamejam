import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActionForm, ConfirmButton, Field, SubmitButton } from "@/components/form";
import { PageHeader } from "@/components/page-header";
import { getDb } from "@/db/client";
import { can, type Actor } from "@/modules/auth/authorization";
import { listUsers } from "@/modules/users/administration";
import { requireActorWho } from "@/server/request";
import { createUserAction, resendActivationAction, resetTwoFactorAction, setUserStatusAction } from "../../actions";

export const metadata: Metadata = { title: "Kullanıcılar" };

const pageHref = (search: string, page: number) =>
  `/yonetim/kullanicilar?${new URLSearchParams({ ...(search && { ara: search }), sayfa: String(page) })}`;

async function UserList({ actor, search, page: requested }: { actor: Actor; search: string; page: number }) {
  const { rows, total, page, pageCount } = await listUsers(getDb(), actor, { search, page: requested });
  if (total === 0) return <p className="panel">{search ? `"${search}" için kullanıcı bulunamadı.` : "Henüz kullanıcı yok."}</p>;
  return (
    <>
      <p className="mb-2 text-muted" role="status">{total} kullanıcı</p>
      <ul className="rows">
        {rows.map((user) => {
          const isActive = user.status === "active";
          const state = !isActive ? "Pasif" : user.isActivated ? "Etkin" : "Etkinleştirme bekliyor";
          return (
            <li key={user.id} className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold">{user.fullName}</p>
                <p className="break-all text-muted">{user.email}</p>
                <p className={isActive ? "text-sm" : "text-sm font-medium text-danger"}>
                  {state}{user.isSystemAdmin && ", sistem yöneticisi"}{user.hasTwoFactor && ", iki aşamalı giriş açık"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {isActive && !user.isActivated && (
                  <ActionForm action={resendActivationAction} className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="userId" value={user.id} />
                    <SubmitButton variant="quiet" label={`Bağlantıyı yenile: ${user.fullName}`}>Bağlantıyı yenile</SubmitButton>
                  </ActionForm>
                )}
                <ActionForm action={setUserStatusAction} className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="userId" value={user.id} />
                  <input type="hidden" name="status" value={isActive ? "inactive" : "active"} />
                  {isActive
                    ? <ConfirmButton key="off" question="Açık oturumları da kapanacak. Emin misin?" label={`${user.fullName} hesabını pasifleştir`}>Pasifleştir</ConfirmButton>
                    : <SubmitButton key="on" variant="quiet" label={`${user.fullName} hesabını etkinleştir`}>Etkinleştir</SubmitButton>}
                </ActionForm>
              </div>
              {user.hasTwoFactor && user.id !== actor.userId && (
                <details className="basis-full">
                  <summary className="inline-flex min-h-11 cursor-pointer items-center text-accent">İki aşamalı girişi sıfırla<span className="sr-only">: {user.fullName}</span></summary>
                  <div className="mt-3 max-w-xl">
                    <ActionForm action={resetTwoFactorAction}>
                      <input type="hidden" name="userId" value={user.id} />
                      <Field label="Gerekçe" name="reason" required minLength={10} maxLength={300} autoComplete="off"
                        hint="Kişinin kimliğini nasıl doğruladığını yaz. Denetim kaydına girer ve silinemez." />
                      <p className="text-muted">Açık oturumları kapanır ve kendisine e-posta gider. Şifresi değişmez.</p>
                      <ConfirmButton question="İki aşamalı giriş kaldırılsın mı?" label={`Sıfırla: ${user.fullName}`}>Sıfırla</ConfirmButton>
                    </ActionForm>
                  </div>
                </details>
              )}
            </li>
          );
        })}
      </ul>
      {pageCount > 1 && (
        <nav aria-label="Sayfalar" className="mt-6 flex flex-wrap items-center gap-4">
          {page > 1 && <Link className="button button-quiet" href={pageHref(search, page - 1)}>Önceki</Link>}
          <span>Sayfa {page} / {pageCount}</span>
          {page < pageCount && <Link className="button button-quiet" href={pageHref(search, page + 1)}>Sonraki</Link>}
        </nav>
      )}
    </>
  );
}

export default async function UsersPage({ searchParams }: PageProps<"/yonetim/kullanicilar">) {
  const actor = await requireActorWho((a) => can(a, "users.manage"));
  const params = await searchParams;
  const search = typeof params.ara === "string" ? params.ara.trim().slice(0, 100) : "";
  const page = Math.min(Math.max(Number.parseInt(String(params.sayfa), 10) || 1, 1), 1_000_000);
  return (
    <>
      <PageHeader title="Kullanıcılar">Rolleri etkinliğin ekip sayfasından verirsin.</PageHeader>
      <details className="panel mb-8">
        <summary className="cursor-pointer font-semibold">Kullanıcı ekle</summary>
        <div className="mt-5 max-w-xl">
          <ActionForm action={createUserAction} clearOnSuccess>
            <Field label="Ad soyad" name="fullName" autoComplete="off" required />
            <Field label="E-posta" name="email" type="email" autoComplete="off" required
              hint="Şifresini kendisi belirlesin diye bu adrese süreli bağlantı gönderilir." />
            <SubmitButton pendingText="Ekleniyor…">Hesap aç</SubmitButton>
          </ActionForm>
        </div>
      </details>
      <form role="search" className="mb-6 flex flex-wrap items-end gap-3" action="/yonetim/kullanicilar">
        <div className="grid min-w-0 flex-1 basis-60 gap-1.5">
          <label htmlFor="ara" className="font-medium">Ad veya e-posta ara</label>
          <input key={search} id="ara" name="ara" type="search" defaultValue={search} maxLength={100} className="control" />
        </div>
        <button type="submit" className="button button-primary">Ara</button>
        {search && <Link href="/yonetim/kullanicilar" className="button button-quiet">Temizle</Link>}
      </form>
      <Suspense key={`${search}:${page}`} fallback={<p role="status" className="panel">Kullanıcılar yükleniyor…</p>}>
        <UserList actor={actor} search={search} page={page} />
      </Suspense>
    </>
  );
}
