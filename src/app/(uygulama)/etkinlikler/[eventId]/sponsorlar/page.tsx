import type { Metadata } from "next";
import { FileField } from "@/components/file-field";
import { ActionForm, ConfirmButton, Field, SelectField, SubmitButton } from "@/components/form";
import { StoredImage } from "@/components/stored-image";
import { getDb } from "@/db/client";
import { formatMoney, SUPPORT_KIND_LABELS, toOptions } from "@/lib/labels";
import { can } from "@/modules/auth/authorization";
import { listSponsors } from "@/modules/resources/sponsors";
import { requireEventActor } from "@/server/event-page";
import { addSupportAction, deleteSponsorAction, deleteSupportAction, saveSponsorAction } from "../support-actions";

export const metadata: Metadata = { title: "Sponsorlar" };
type Sponsor = Awaited<ReturnType<typeof listSponsors>>[number];

function SponsorForm({ eventId, sponsor }: { eventId: string; sponsor?: Sponsor }) {
  return (
    <ActionForm action={saveSponsorAction} clearOnSuccess={!sponsor}>
      <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="sponsorId" value={sponsor?.id ?? ""} />
      <Field label="Ad" name="name" defaultValue={sponsor?.name} required minLength={2} maxLength={120} />
      <Field label="Kategori" name="category" defaultValue={sponsor?.category ?? ""} maxLength={60} hint="Örneğin Altın sponsor. Etkinlik sayfasında görünür." />
      <Field label="Bağlantı" name="url" type="url" defaultValue={sponsor?.url ?? ""} placeholder="https://" />
      <FileField label={sponsor?.logoFileId ? "Yeni logo" : "Logo"} name="logoToken" purpose="sponsor_logo" eventId={eventId} accept="image/jpeg,image/png,image/webp" />
      <SubmitButton>{sponsor ? "Sponsoru kaydet" : "Sponsor ekle"}</SubmitButton>
    </ActionForm>
  );
}

export default async function SponsorsPage({ params }: PageProps<"/etkinlikler/[eventId]/sponsorlar">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "event.manage", { eventId: id }));
  const sponsors = await listSponsors(getDb(), actor, eventId);
  const event = <input type="hidden" name="eventId" value={eventId} />;
  return (
    <div className="grid max-w-3xl gap-8">
      {sponsors.length === 0 ? <p className="panel">Henüz sponsor yok.</p> : (
        <ul className="rows">
          {sponsors.map((s) => (
            <li key={s.id} className="grid gap-3">
              <div className="flex flex-wrap items-center gap-4">
                {s.logoFileId && <StoredImage fileId={s.logoFileId} alt="" sizes="96px" className="h-14 w-24 object-contain" />}
                <div><h2 className="text-lg font-semibold">{s.name}</h2><p className="text-muted">{[s.category, s.url].filter(Boolean).join(", ")}</p></div>
              </div>
              {s.supports.length > 0 && (
                <ul className="grid gap-1">
                  {s.supports.map((x) => (
                    <li key={x.id} className="flex flex-wrap items-center justify-between gap-3">
                      <span>{SUPPORT_KIND_LABELS[x.kind]} destek{x.description && `: ${x.description}`}, <strong className="tabular-nums">{formatMoney(x.value)}</strong></span>
                      <ActionForm action={deleteSupportAction}>{event}<input type="hidden" name="supportId" value={x.id} /><ConfirmButton question="Destek silinsin mi?" label={`${s.name} desteğini sil`}>Sil</ConfirmButton></ActionForm>
                    </li>
                  ))}
                </ul>
              )}
              <details>
                <summary className="link min-h-11 cursor-pointer py-2" aria-label={`Destek ekle veya düzenle: ${s.name}`}>Destek ekle veya düzenle</summary>
                <div className="grid gap-6 sm:grid-cols-2">
                  <div className="panel">
                    <h3 className="mb-4 font-semibold">Destek ekle</h3>
                    <ActionForm action={addSupportAction} clearOnSuccess>
                      {event}<input type="hidden" name="sponsorId" value={s.id} />
                      <SelectField label="Tür" name="kind" placeholder={null} defaultValue="cash" options={toOptions(SUPPORT_KIND_LABELS)} />
                      <Field label="Tutar veya karşılığı (TL)" name="value" inputMode="decimal" required />
                      <Field label="Açıklama" name="description" maxLength={300} />
                      <SubmitButton>Desteği kaydet</SubmitButton>
                    </ActionForm>
                  </div>
                  <div className="panel grid gap-4">
                    <h3 className="font-semibold">Bilgileri düzenle</h3>
                    <SponsorForm eventId={eventId} sponsor={s} />
                    <ActionForm action={deleteSponsorAction}>{event}<input type="hidden" name="sponsorId" value={s.id} /><ConfirmButton question="Sponsor silinsin mi?">Sponsoru sil</ConfirmButton></ActionForm>
                  </div>
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
      <section className="panel" aria-labelledby="yeni"><h2 id="yeni" className="mb-4 text-xl font-semibold">Yeni sponsor</h2><SponsorForm eventId={eventId} /></section>
    </div>
  );
}
