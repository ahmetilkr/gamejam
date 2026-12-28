import type { Metadata } from "next";
import { ActionForm, CheckboxField, ConfirmButton, Field, SubmitButton, TextAreaField } from "@/components/form";
import { getDb } from "@/db/client";
import { eventRole } from "@/db/schema";
import { toInputValue } from "@/lib/istanbul-time";
import { formatDateTime, ROLE_LABELS } from "@/lib/labels";
import { listAnnouncements } from "@/modules/announcements/announcements";
import { can } from "@/modules/auth/authorization";
import { requireEventActor } from "@/server/event-page";
import { deleteAnnouncementAction, saveAnnouncementAction } from "../support-actions";

export const metadata: Metadata = { title: "Duyurular" };
type Announcement = Awaited<ReturnType<typeof listAnnouncements>>[number];

function AnnouncementForm({ eventId, item }: { eventId: string; item?: Announcement }) {
  return (
    <ActionForm action={saveAnnouncementAction} clearOnSuccess={!item}>
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="announcementId" value={item?.id ?? ""} />
      <Field label="Başlık" name="title" defaultValue={item?.title} required minLength={3} maxLength={150} />
      <TextAreaField label="Metin" name="body" defaultValue={item?.body} required maxLength={5000} />
      <fieldset>
        <legend className="font-medium">Kimler görsün</legend>
        <p className="text-sm text-muted">Hiçbirini seçmezsen etkinlikteki herkes görür.</p>
        <div className="flex flex-wrap gap-x-6">{eventRole.enumValues.map((r) => <CheckboxField key={r} label={ROLE_LABELS[r]} name="roles[]" value={r} defaultChecked={item?.roles.includes(r)} />)}</div>
      </fieldset>
      <Field label="Yayın zamanı" name="publishAt" type="datetime-local" defaultValue={toInputValue(item?.publishAt)} hint="Boş bırakırsan hemen yayınlanır. Yayınlanan duyuru değiştirilemez." />
      <CheckboxField label="E-postayla da gönder" name="sendsEmail" defaultChecked={item?.sendsEmail} />
      <SubmitButton>{item ? "Duyuruyu kaydet" : "Duyuru ekle"}</SubmitButton>
    </ActionForm>
  );
}

export default async function AnnouncementsPage({ params }: PageProps<"/etkinlikler/[eventId]/duyurular">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "event.view", { eventId: id }));
  const items = await listAnnouncements(getDb(), actor, eventId);
  const manages = can(actor, "event.manage", { eventId });
  return (
    <div className="grid max-w-3xl gap-10">
      {items.length === 0 ? <p className="panel">Henüz duyuru yok.</p> : (
        <ul className="rows">
          {items.map((a) => (
            <li key={a.id}>
              <h2 className="text-xl font-semibold">{a.title}</h2>
              <p className="mb-2 text-sm text-muted">{a.author}, {a.isPublished ? formatDateTime(a.publishAt) : `${formatDateTime(a.publishAt)} tarihinde yayınlanacak`}{manages && `. ${a.roles.length ? a.roles.map((r) => ROLE_LABELS[r]).join(", ") : "Herkes"} görür`}</p>
              <p className="whitespace-pre-line">{a.body}</p>
              {manages && (
                <div className="mt-2 flex flex-wrap items-start gap-4">
                  {!a.isPublished && <details className="min-w-0 flex-1"><summary className="link min-h-11 cursor-pointer py-2" aria-label={`${a.title} duyurusunu düzenle`}>Düzenle</summary><div className="panel"><AnnouncementForm eventId={eventId} item={a} /></div></details>}
                  <ActionForm action={deleteAnnouncementAction}>
                    <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="announcementId" value={a.id} />
                    <ConfirmButton question="Duyuru silinsin mi?" label={`${a.title} duyurusunu sil`}>Sil</ConfirmButton>
                  </ActionForm>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {manages && <section className="panel" aria-labelledby="yeni"><h2 id="yeni" className="mb-4 text-xl font-semibold">Yeni duyuru</h2><AnnouncementForm eventId={eventId} /></section>}
    </div>
  );
}
