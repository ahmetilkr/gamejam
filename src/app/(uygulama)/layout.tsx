import { cookies } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { ActionForm, SubmitButton } from "@/components/form";
import { ViewControls } from "@/components/home/view-controls";
import { readWalker, WALKER_COOKIE } from "@/components/street/walker";
import { WalkerPicker } from "@/components/street/walker-picker";
import { getDb } from "@/db/client";
import { COLOR_SCHEME_COOKIE, readColorScheme } from "@/lib/color-scheme";
import { can, isRestricted, managesAnyEvent } from "@/modules/auth/authorization";
import { countUnread } from "@/modules/notifications/notify";
import { getActor } from "@/server/request";
import { logoutAction } from "../(hesap)/actions";
import styles from "./uygulama.module.css";

/** Menü yalnızca kolaylık içindir; yetki her sayfada ve işlemde ayrıca denetlenir. */
async function Navigation() {
  const actor = await getActor();
  if (!actor) return null;
  const [unread, store] = await Promise.all([countUnread(getDb(), actor), cookies()]);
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
    <>
      <nav aria-label="Ana menü">
        <ul>{links.map(([href, label]) => <li key={href}><Link href={href} prefetch={false}>{label}</Link></li>)}</ul>
      </nav>
      <div className={styles.tools}>
        <ViewControls current={readColorScheme(store.get(COLOR_SCHEME_COOKIE)?.value)} />
        <ActionForm action={logoutAction} className="flex items-center gap-2">
          <SubmitButton variant="quiet" pendingText="Çıkılıyor…">Çıkış yap</SubmitButton>
        </ActionForm>
        <WalkerPicker initial={readWalker(store.get(WALKER_COOKIE)?.value, actor.userId)} />
      </div>
    </>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.shell}>
      <a href="#icerik" className="sr-only focus:not-sr-only focus:p-3">İçeriğe geç</a>
      <header className={styles.header}>
        <div className={styles.bar}>
          <Link href="/panel" prefetch={false} className={styles.logo}>Game Jam</Link>
          <Suspense fallback={<div className="min-h-11" />}><Navigation /></Suspense>
        </div>
      </header>
      <main id="icerik" className={styles.main}><div>{children}</div></main>
    </div>
  );
}
