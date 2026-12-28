import type { Metadata } from "next";
import { ActionForm, Field, SelectField, SubmitButton } from "@/components/form";
import { PageHeader } from "@/components/page-header";
import { getDb } from "@/db/client";
import { can } from "@/modules/auth/authorization";
import { listAccessibleEvents } from "@/modules/events/team-roles";
import { requireActorWho } from "@/server/request";
import { createEventAction } from "../../etkinlikler/[eventId]/configuration-actions";

export const metadata: Metadata = { title: "Etkinlik ekle" };

export default async function NewEventPage() {
  const actor = await requireActorWho((a) => can(a, "events.create"));
  const events = await listAccessibleEvents(getDb(), actor);
  return (
    <div className="max-w-xl">
      <PageHeader title="Etkinlik ekle">Etkinlik taslak olarak açılır. Yayınlayana kadar yalnızca yönetenler görür.</PageHeader>
      <ActionForm action={createEventAction}>
        <Field label="Etkinlik adı" name="name" required maxLength={120} />
        <Field label="Yıl" name="year" type="number" min={2000} max={2200} defaultValue={new Date().getFullYear()} required />
        <SelectField label="Ayarları kopyalanacak etkinlik" name="copyFromEventId" placeholder="Kopyalama, boş başla"
          options={events.map((e) => ({ value: e.id, label: `${e.name} (${e.year})` }))}
          hint="Ayarlar, kontenjanlar, tema, form ve kriterler kopyalanır. Tarihler ve kişiler kopyalanmaz." />
        <fieldset className="panel grid gap-5">
          <legend className="px-2 font-semibold">Boş başlarken geçerli ayarlar</legend>
          <Field label="Devam eşiği (%)" name="attendanceThresholdPercent" type="number" min={0} max={100} defaultValue={70} required />
          <Field label="Geç kalınan oturum yüzde kaç sayılsın" name="lateAttendancePercent" type="number" min={0} max={100} defaultValue={50} required />
          <Field label="Davete cevap süresi (saat)" name="invitationResponseHours" type="number" min={1} max={720} defaultValue={72} required />
        </fieldset>
        <SubmitButton pendingText="Ekleniyor…">Etkinliği ekle</SubmitButton>
      </ActionForm>
    </div>
  );
}
