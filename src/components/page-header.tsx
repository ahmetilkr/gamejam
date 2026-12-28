import type { ReactNode } from "react";

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="mb-8 grid gap-2">
      <h1 className="text-3xl font-bold tracking-tight text-balance">{title}</h1>
      {children && <p className="max-w-prose text-muted">{children}</p>}
    </header>
  );
}
