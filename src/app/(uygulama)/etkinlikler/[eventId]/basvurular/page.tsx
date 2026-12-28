import type { Metadata } from "next";
import Link from "next/link";
import { Pagination } from "@/components/pagination";
import { getDb } from "@/db/client";
import { APPLICATION_STATUS_LABELS, CATEGORY_LABELS, gradeLabel } from "@/lib/labels";
import { can } from "@/modules/auth/authorization";
import { listApplications } from "@/modules/applications/evaluation";
import { requireEventActor } from "@/server/event-page";
import { readApplicationFilter } from "./application-filter";

export const metadata: Metadata = { title: "Başvurular" };

export default async function ApplicationsPage({ params, searchParams }: PageProps<"/etkinlikler/[eventId]/basvurular">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "applications.review", { eventId: id }));
  const { filter, query } = readApplicationFilter(await searchParams);
  const { rows, total, page, pageCount } = await listApplications(getDb(), actor, eventId, filter);
  const path = `/etkinlikler/${eventId}/basvurular`;
  const select = (name: string, label: string, options: Record<string, string>, all = "Hepsi") => (
    <label className="grid gap-1 text-sm">{label}
      <select key={query[name]} name={name} defaultValue={query[name] ?? ""} className="control">
        <option value="">{all}</option>
        {Object.entries(options).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </label>
  );
  return (
    <>
      <form role="search" className="panel mb-6 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4" action={path}>
        <label className="grid gap-1 text-sm">Ad, numara veya e-posta<input key={query.ara} name="ara" type="search" defaultValue={query.ara} maxLength={100} className="control" /></label>
        {select("durum", "Durum", APPLICATION_STATUS_LABELS)}
        {select("kategori", "Kategori", CATEGORY_LABELS)}
        {select("sinif", "Sınıf", Object.fromEntries([1, 2, 3, 4, 5, 6, 0].map((g) => [g, gradeLabel(g)])))}
        {select("onay", "Doğrulama", { yes: "Tamam", no: "Eksik" })}
        {select("onceki", "Önceki yıllar", { 1: "Daha önce reddedilenler" })}
        {select("sira", "Sıralama", { date: "En yeni", gpa: "Ortalama", name: "Ad" }, "Puan")}
        <div className="flex gap-2">
          <button type="submit" className="button button-primary">Uygula</button>
          <Link href={path} className="button button-quiet">Temizle</Link>
        </div>
      </form>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p role="status">{total} başvuru</p>
        {total > 0 && <a className="button button-quiet" href={`${path}/disa-aktar?${new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => Boolean(e[1])))}`} download>CSV indir</a>}
      </div>
      {total === 0 ? <p className="panel">Bu süzgece uyan başvuru yok.</p> : (
        <ul className="rows">
          {rows.map((r) => (
            <li key={r.id} className="grid gap-x-4 gap-y-1 sm:grid-cols-[1fr_auto] sm:items-center">
              <div>
                <Link href={`${path}/${r.id}`} className="link text-lg font-semibold">{r.fullName}</Link>
                <p className="text-muted">{[CATEGORY_LABELS[r.category], gradeLabel(r.gradeYear), r.department, r.gpa && `Ort. ${r.gpa.replace(".", ",")}`].filter(Boolean).join(", ")}</p>
                <p className="text-sm">
                  {[!r.emailVerifiedAt && "E-posta doğrulanmadı", !r.studentVerifiedAt && "Öğrencilik onayı bekliyor", r.previouslyRejected && "Önceki yıl reddedildi"].filter(Boolean).join(". ")}
                </p>
              </div>
              <div className="sm:text-right">
                <p className="text-lg font-semibold tabular-nums">{r.totalScore ? `${Number(r.totalScore).toLocaleString("tr-TR")} puan` : "Puansız"}</p>
                <p className="text-muted">{APPLICATION_STATUS_LABELS[r.status]}, {r.reviewCount} değerlendirme</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Pagination path={path} query={query} page={page} pageCount={pageCount} />
    </>
  );
}
