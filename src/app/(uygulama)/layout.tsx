import Link from "next/link";
import { Suspense } from "react";
import { ActionForm, SubmitButton } from "@/components/form";
import { getDb } from "@/db/client";
import { can, isRestricted, managesAnyEvent } from "@/modules/auth/authorization";
import { countUnread } from "@/modules/notifications/notify";
import { getActor } from "@/server/request";
import { logoutAction } from "../(hesap)/actions";

/** Menü yalnızca kolaylık içindir; yetki her sayfada ve işlemde ayrıca denetlenir. */
async function Navigation() {
  const actor = await getActor();
  if (!actor) return null;
  const unread = await countUnread(getDb(), actor);
  const links = isRestricted(actor) ? [] : [
    ["/panel", "Etkinliklerim"],
    ["/bildirimler", unread ? `Bildirimler (${unread})` : "Bildirimler"],
    ...(managesAnyEvent(actor) ? [["/karsilastirma", "Karşılaştırma"]] : []),
    ...(can(actor, "users.manage") ? [["/yonetim/kullanicilar", "Kullanıcılar"], ["/yonetim/guvenlik", "Güvenlik"], ["/yonetim/denetim", "Denetim"]] : []),
    ...(can(actor, "events.create") ? [["/yonetim/bolumler", "Bölümler"], ["/yonetim/e-postalar", "E-posta metinleri"]] : []),
    ["/belgelerim", "Belgelerim"],
    ["/profil", "Profil"],
  ];
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
      <nav aria-label="Ana menü">
        <ul className="flex flex-wrap gap-x-5">
          {links.map(([href, label]) => (
            <li key={href}><Link href={href} prefetch={false} className="inline-flex min-h-11 items-center hover:underline">{label}</Link></li>
          ))}
        </ul>
      </nav>
      <ActionForm action={logoutAction} className="flex items-center gap-2">
        <SubmitButton variant="quiet" pendingText="Çıkılıyor…">Çıkış yap</SubmitButton>
      </ActionForm>
    </div>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#icerik" className="sr-only focus:not-sr-only focus:p-3">İçeriğe geç</a>
      <div className="border-b border-rule bg-surface">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-3">
          <Link href="/panel" className="font-semibold text-accent">Game Jam Yönetim</Link>
          <Suspense fallback={<div className="min-h-11" />}><Navigation /></Suspense>
        </div>
      </div>
      <main id="icerik" className="mx-auto w-full max-w-5xl flex-1 px-5 py-10">{children}</main>
    </>
  );
}
