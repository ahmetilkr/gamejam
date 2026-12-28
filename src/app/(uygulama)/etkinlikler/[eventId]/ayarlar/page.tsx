import type { Metadata } from "next";
import { ActionForm, CheckboxField, Field, SelectField, SubmitButton } from "@/components/form";
import { getDb } from "@/db/client";
import { TIE_BREAKER_LABELS } from "@/lib/labels";
import { can } from "@/modules/auth/authorization";
import { getEventConfiguration } from "@/modules/events/configuration";
import { orNotFound, requireEventActor } from "@/server/event-page";
import { updateSettingsAction } from "../configuration-actions";

export const metadata: Metadata = { title: "Ayarlar" };

function Group({ title, children, note }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <fieldset className="panel">
      <legend className="px-2 text-lg font-semibold">{title}</legend>
      {note && <p className="mb-4 text-muted">{note}</p>}
      <div className="grid gap-5 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

export default async function EventSettingsPage({ params }: PageProps<"/etkinlikler/[eventId]/ayarlar">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "event.manage", { eventId: id }));
  const { event, settings: s, quotas } = await orNotFound(getEventConfiguration(getDb(), actor, eventId));
  const quota = (category: "programmer" | "designer") => quotas.find((q) => q.category === category);
  const number = { type: "number", min: 0 } as const;
  return (
    <ActionForm action={updateSettingsAction} className="grid max-w-3xl gap-6">
      <input type="hidden" name="eventId" value={eventId} />
      <Group title="Kontenjanlar">
        {(["programmer", "designer"] as const).map((category) => (
          <Field key={category} label={category === "programmer" ? "Programcı" : "Tasarımcı"} name={`${category}Capacity`} {...number}
            defaultValue={quota(category)?.capacity ?? 0} hint={`Şu an dolu: ${quota(category)?.filled ?? 0}`} />
        ))}
        <SelectField label="Kontenjan ne zaman dolar" name="quotaHeldOn" placeholder={null} defaultValue={s?.quotaHeldOn}
          options={[{ value: "invitation", label: "Davet gönderilince" }, { value: "acceptance", label: "Öğrenci kabul edince" }]} />
        <Field label="Davete cevap süresi (saat)" name="invitationResponseHours" {...number} min={1} defaultValue={s?.invitationResponseHours} />
      </Group>
      <Group title="Seçim öncelikleri" note="Bu puanlar değerlendirme puanına eklenir.">
        {[1, 2, 3, 4].map((grade) => (
          <Field key={grade} label={`${grade}. sınıf ek puanı`} name={`grade${grade}`} inputMode="decimal" defaultValue={s?.gradeBonusPoints[grade] ?? 0} />
        ))}
        <Field label="Önceki yıl reddedilene ek puan" name="previousRejectionBonusPoints" inputMode="decimal" defaultValue={Number(s?.previousRejectionBonusPoints ?? 0)} />
        <SelectField label="Puan eşitse" name="selectionTieBreaker" placeholder={null} defaultValue={s?.selectionTieBreaker}
          options={[{ value: "earliest_application", label: "Önce başvuran" }, { value: "higher_gpa", label: "Ortalaması yüksek olan" }]} />
      </Group>
      <Group title="Öğrenci doğrulaması" note="Öğrenci bilgi sistemine bağlantı yoktur; doğrulama aşağıdaki yolla yapılır.">
        <SelectField label="Öğrenciliği ne kanıtlar" name="studentVerification" placeholder={null} defaultValue={s?.studentVerification}
          options={[{ value: "organizer", label: "Organizatörün transkript onayı" }, { value: "university_email", label: "Doğrulanmış üniversite e-postası" }]} />
        <Field label="Üniversite e-posta alan adları" name="studentEmailDomains"
          defaultValue={s?.studentEmailDomains.length ? s.studentEmailDomains.join(", ") : "ogr.balikesir.edu.tr, balikesir.edu.tr"}
          hint="Başvuru yalnızca bu adreslerle yapılır. Virgülle ayır." />
      </Group>
      <Group title="Takımlar">
        <Field label="Takım sayısı" name="teamCount" {...number} min={1} defaultValue={s?.teamCount ?? ""} />
        <Field label="Takım başına programcı" name="programmersPerTeam" {...number} defaultValue={s?.programmersPerTeam ?? ""} />
        <Field label="Takım başına tasarımcı" name="designersPerTeam" {...number} defaultValue={s?.designersPerTeam ?? ""} />
      </Group>
      <Group title="Devam">
        <Field label="Devam eşiği (%)" name="attendanceThresholdPercent" {...number} max={100} defaultValue={s?.attendanceThresholdPercent} />
        <Field label="Geç kalınan oturum yüzde kaç sayılsın" name="lateAttendancePercent" {...number} max={100} defaultValue={s?.lateAttendancePercent} />
        <Field label="Kaç dakika sonra gelen geç sayılır" name="lateAfterMinutes" {...number} max={240} defaultValue={s?.lateAfterMinutes ?? 15} />
        <Field label="QR kodunun geçerlilik süresi (saniye)" name="qrValidSeconds" {...number} min={20} max={600} defaultValue={s?.qrValidSeconds ?? 90} />
      </Group>
      <Group title="Jüri">
        <SelectField label="Puan eşitse" name="juryTieBreaker" placeholder={null} defaultValue={s?.juryTieBreaker ?? "criterion"} options={Object.entries(TIE_BREAKER_LABELS).map(([value, label]) => ({ value, label }))} />
      </Group>
      <Group title="Halk oylaması">
        <CheckboxField label="Oy vermek için giriş gerekir" name="publicVoteRequiresLogin" defaultChecked={s?.publicVoteRequiresLogin ?? true}
          hint="Kapatırsan aynı kişinin birden çok oy vermesini engellemek zorlaşır." />
      </Group>
      <Group title="Medya">
        <CheckboxField label="Paylaşımlar organizatör onayından sonra görünür" name="mediaRequiresApproval" defaultChecked={s?.mediaRequiresApproval ?? true} />
      </Group>
      <Group title="Kişisel veriler">
        <Field label="Arşivden kaç ay sonra silinsin" name="personalDataRetentionMonths" {...number} min={1} max={120} defaultValue={s?.personalDataRetentionMonths ?? 24}
          hint="Transkript, ad, telefon, e-posta ve form cevapları silinir. Öğrenci numarası ve sonuç kalır." />
      </Group>
      {event.status !== "archived" && <SubmitButton pendingText="Kaydediliyor…">Ayarları kaydet</SubmitButton>}
    </ActionForm>
  );
}
