"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function TabLinks({ items, label }: { items: { href: string; label: string }[]; label: string }) {
  const path = usePathname();
  return (
    <nav aria-label={label} className="mb-8 border-b border-rule">
      <ul className="flex flex-wrap gap-x-1">
        {items.map(({ href, label: text }) => {
          const current = path === href || path.startsWith(`${href}/`);
          return (
            <li key={href}>
              <Link href={href} aria-current={current ? "page" : undefined}
                className={`-mb-px inline-flex min-h-11 items-center border-b-2 px-3 ${current ? "border-accent font-semibold text-accent" : "border-transparent hover:border-rule"}`}>
                {text}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
