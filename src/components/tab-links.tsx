"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";

type Item = { href: string; label: string; group?: string };
/** Bundan uzun menü iki satıra bölünür: önce bölümler, altında açık bölümün sayfaları. */
const FLAT_LIMIT = 8;

export function TabLinks({ items, label }: { items: Item[]; label: string }) {
  const path = usePathname();
  const isCurrent = (href: string) => path === href || path.startsWith(`${href}/`);
  const groups = [...new Set(items.map((i) => i.group))];
  if (items.length <= FLAT_LIMIT || groups.length < 2) return <Row label={label} links={items.map((i) => ({ ...i, current: isCurrent(i.href) }))} />;
  const active = items.find((i) => isCurrent(i.href))?.group;
  const siblings = items.filter((i) => i.group === active);
  return (
    <div className="mb-8">
      <Row label={label} isTop links={groups.map((group) => ({ href: items.find((i) => i.group === group)!.href, label: group!, current: group === active }))} />
      {active && siblings.length > 1 && <Row label={`${active} sayfaları`} links={siblings.map((i) => ({ ...i, current: isCurrent(i.href) }))} isLast />}
    </div>
  );
}

/** Sayfa gelene kadar basılan sekmede görünür; yavaş bağlantıda tıklamanın algılandığını gösterir. */
export function PendingMark() {
  const { pending } = useLinkStatus();
  return <span aria-hidden="true" className={`ml-2 size-2 rounded-full bg-accent ${pending ? "pending-mark" : "invisible"}`} />;
}

function Row({ links, label, isTop, isLast }: { links: (Item & { current: boolean })[]; label: string; isTop?: boolean; isLast?: boolean }) {
  return (
    <nav aria-label={label} className={`border-b border-rule ${isTop || isLast ? "" : "mb-8"}`}>
      <ul className="flex flex-wrap gap-x-1">
        {links.map(({ href, label: text, current }) => (
          <li key={href}>
            <Link href={href} prefetch={false} aria-current={current ? (isTop ? "true" : "page") : undefined}
              className={`-mb-px inline-flex min-h-11 items-center border-b-2 px-3 ${current ? "border-accent font-semibold text-accent" : "border-transparent hover:border-rule"}`}>
              {text}<PendingMark />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
