import Link from "next/link";

/** `query` süzgeçleri korur; sayfa numarası `sayfa` adıyla eklenir. */
export function Pagination({ path, query, page, pageCount }: { path: string; query: Record<string, string | undefined>; page: number; pageCount: number }) {
  if (pageCount <= 1) return null;
  const href = (target: number) => `${path}?${new URLSearchParams({ ...Object.fromEntries(Object.entries(query).filter((e): e is [string, string] => Boolean(e[1]))), sayfa: String(target) })}`;
  return (
    <nav aria-label="Sayfalar" className="mt-6 flex items-center gap-4">
      {page > 1 && <Link className="button button-quiet" href={href(page - 1)}>Önceki</Link>}
      <span>{page} / {pageCount}</span>
      {page < pageCount && <Link className="button button-quiet" href={href(page + 1)}>Sonraki</Link>}
    </nav>
  );
}
