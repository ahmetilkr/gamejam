"use client";

import Link from "next/link";
import menu from "./menu.module.css";
import { useSelection } from "./use-selection";

export type ShelfItem = {
  id: string; type: string; title: string; body: string; eventName: string; number: string; date: string; verifyPath: string;
  /** İptal edilmediyse `null`. */
  revokeReason: string | null;
};

/** Solda madalyalar ve kupalar, sağda seçilen belge. */
export function CertificateShelf({ items }: { items: ShelfItem[] }) {
  const { selected: c, select, detail } = useSelection(items);
  const isRevoked = c.revokeReason !== null;
  return (
    <div className={menu.menu}>
      <ul className={menu.badges}>
        {items.map((item) => (
          <li key={item.id}>
            <button type="button" aria-pressed={item === c} onClick={() => select(item.id)}>
              <i className={menu.icon} data-type={item.type} data-revoked={item.revokeReason !== null || undefined} aria-hidden />
              <span className="font-semibold">{item.title}</span>
              <small>{item.eventName}{item.revokeReason !== null && ", iptal edildi"}</small>
            </button>
          </li>
        ))}
      </ul>
      <div ref={detail} className={menu.detail}>
        <div className={`${menu.stay} ${menu.certificate}`} aria-live="polite">
          <i className={menu.icon} data-type={c.type} data-revoked={isRevoked || undefined} aria-hidden />
          <div className="grid gap-2"><h2>{c.title}</h2><p className={menu.lead}>{c.body}</p></div>
          <dl>
            <div><dt>Etkinlik</dt><dd>{c.eventName}</dd></div>
            <div><dt>Belge numarası</dt><dd>{c.number}</dd></div>
            <div><dt>Verildiği gün</dt><dd>{c.date}</dd></div>
          </dl>
          {isRevoked ? <p className="font-medium text-danger">İptal edildi: {c.revokeReason}</p> : (
            <div className="flex flex-wrap gap-3">
              <a className="button button-primary" href={`/api/belgeler/${c.id}`} aria-label={`${c.eventName}, ${c.title} PDF indir`}>PDF indir</a>
              <Link className="button button-quiet" href={c.verifyPath} prefetch={false}>Doğrulama sayfası</Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
