import type { Metadata } from "next";
import { z } from "zod";
import { Field, SelectField } from "@/components/form";
import { PageHeader } from "@/components/page-header";
import { Pagination } from "@/components/pagination";
import { getDb } from "@/db/client";
import { formatDateTime } from "@/lib/labels";
import { readParams } from "@/lib/search-params";
import { listAuditLogs } from "@/modules/audit/list";
import { can } from "@/modules/auth/authorization";
import { requireActorWho } from "@/server/request";

export const metadata: Metadata = { title: "Denetim kayıtları" };

export default async function AuditPage({ searchParams }: PageProps<"/yonetim/denetim">) {
  const actor = await requireActorWho((a) => can(a, "users.manage"));
  const read = readParams(await searchParams);
  const [query, eventId] = [read.text("ara").trim(), z.uuid().safeParse(read.text("etkinlik")).data];
  const { rows, total, page, pageCount, events } = await listAuditLogs(getDb(), actor, { query, eventId, page: read.page() });
  return (
    <>
      <PageHeader title="Denetim kayıtları">Kim, ne zaman, neyi değiştirdi. Kayıtlar değiştirilemez.</PageHeader>
      <form className="mb-6 flex flex-wrap items-end gap-4">
        <Field label="İşlem veya kişi" name="ara" type="search" defaultValue={query} maxLength={100} />
        <SelectField label="Etkinlik" name="etkinlik" placeholder="Hepsi" defaultValue={eventId} options={events.map((e) => ({ value: e.id, label: `${e.name} (${e.year})` }))} />
        <button className="button button-quiet">Ara</button>
      </form>
      <p role="status" className="mb-2 text-muted">{total.toLocaleString("tr-TR")} kayıt</p>
      <ul className="rows">
        {rows.map((r) => {
          const changes = Object.entries(r.changes as Record<string, unknown>);
          return (
            <li key={r.id}>
              <p><code className="font-semibold">{r.action}</code> <span className="text-muted">{r.targetTable}</span></p>
              <p>{[r.actor ?? "Sistem", r.event, formatDateTime(r.createdAt)].filter(Boolean).join(", ")}</p>
              {changes.length > 0 && <p className="break-words text-muted">{changes.map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : String(v)}`).join("; ")}</p>}
            </li>
          );
        })}
      </ul>
      <Pagination path="/yonetim/denetim" query={{ ara: query, etkinlik: eventId }} page={page} pageCount={pageCount} />
    </>
  );
}
