import type { Metadata } from "next";
import { ActionForm, CheckboxField, ConfirmButton, Field, SubmitButton, TextAreaField } from "@/components/form";
import { getDb } from "@/db/client";
import { formatDate } from "@/lib/labels";
import { can } from "@/modules/auth/authorization";
import { CERTIFICATE_TYPE_KEYS, CERTIFICATE_TYPES, getCertificateManagement } from "@/modules/certificates/certificates";
import { requireEventActor } from "@/server/event-page";
import { issueCertificatesAction, replaceCertificateAction, revokeCertificateAction, saveCertificateTemplateAction } from "../support-actions";

export const metadata: Metadata = { title: "Sertifikalar" };

export default async function CertificatesPage({ params }: PageProps<"/etkinlikler/[eventId]/sertifikalar">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "event.manage", { eventId: id }));
  const { templates, issued, threshold } = await getCertificateManagement(getDb(), actor, eventId);
  return (
    <div className="grid gap-6">
      <p className="max-w-prose text-muted">Belge bir kez düzenlenir ve üzerindeki yazı sonradan değişmez. Devam eşiği %{threshold}; Ayarlar sayfasından değişir.</p>
      {CERTIFICATE_TYPE_KEYS.map((type) => {
        const { label, rule, design } = CERTIFICATE_TYPES[type];
        const template = templates.find((t) => t.type === type);
        const current = template?.design ?? { ...design, signerName: "", signerTitle: "" };
        const own = issued.filter((c) => c.type === type);
        const valid = own.filter((c) => !c.revokedAt);
        return (
          <section key={type} className="panel grid gap-4" aria-labelledby={`tur-${type}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id={`tur-${type}`} className="text-xl font-semibold">{label}</h2>
                <p className="text-muted">{rule}. {valid.length} geçerli belge{template?.conditions.autoIssue && ", kendiliğinden düzenlenir"}</p>
              </div>
              {template && (
                <div className="flex flex-wrap items-start gap-3">
                  <a className="button button-quiet" href={`/etkinlikler/${eventId}/sertifikalar/onizleme?tur=${type}`} download>Örnek PDF</a>
                  <ActionForm action={issueCertificatesAction}><input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="type" value={type} /><SubmitButton label={`${label} düzenle`}>Belgeleri düzenle</SubmitButton></ActionForm>
                </div>
              )}
            </div>
            <details>
              <summary className="link min-h-11 cursor-pointer py-2">{template ? "Metin ve koşullar" : "Belgeyi hazırla"}</summary>
              <ActionForm action={saveCertificateTemplateAction} className="mt-3 grid max-w-2xl gap-4">
                <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="type" value={type} />
                <Field label="Başlık" name="title" defaultValue={current.title} required maxLength={80} />
                <TextAreaField label="Metin" name="body" defaultValue={current.body} rows={3} required maxLength={400} hint={`Kullanabileceğin alanlar: {ad}, {etkinlik}, {yil}${type === "award" ? ", {detay} (ödülün adı)" : ""}. Kişinin adı metnin üstünde ayrıca yazar.`} />
                <Field label="İmzalayan" name="signerName" defaultValue={current.signerName} maxLength={100} />
                <Field label="Görevi" name="signerTitle" defaultValue={current.signerTitle} maxLength={100} />
                {type === "participation" && <>
                  <CheckboxField label={`Eğitimlere en az %${threshold} katılmış olsun`} name="requiresAttendance" defaultChecked={template?.conditions.requiresAttendance} />
                  <CheckboxField label="Takımı oyun teslim etmiş olsun" name="requiresSubmission" defaultChecked={template?.conditions.requiresSubmission} />
                </>}
                <CheckboxField label={type === "award" ? "Sonuçlar açıklanınca kendiliğinden düzenle" : "Etkinlik bitince kendiliğinden düzenle"} name="autoIssue" defaultChecked={template?.conditions.autoIssue} />
                <SubmitButton>Kaydet</SubmitButton>
              </ActionForm>
            </details>
            {own.length > 0 && (
              <details>
                <summary className="link min-h-11 cursor-pointer py-2">Düzenlenen belgeler ({own.length})</summary>
                <ul className="rows">
                  {own.map((c) => (
                    <li key={c.id} className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-medium">{c.content.fullName}</p>
                        <p className="text-muted">{c.certificateNo}, {formatDate(c.createdAt)}{c.subjectKey && `, ${c.subjectKey.split(":")[0]}`}</p>
                        {c.revokedAt && <p className="font-medium text-danger">{formatDate(c.revokedAt)} tarihinde iptal edildi: {c.revokeReason}</p>}
                      </div>
                      {c.revokedAt ? (
                        !valid.some((v) => v.userId === c.userId && v.subjectKey === c.subjectKey) && <ActionForm action={replaceCertificateAction}><input type="hidden" name="certificateId" value={c.id} /><SubmitButton variant="quiet" label={`${c.content.fullName} için yenisini düzenle`}>Yenisini düzenle</SubmitButton></ActionForm>
                      ) : (
                        <div className="flex flex-wrap items-start gap-3">
                          <a className="button button-quiet" href={`/api/belgeler/${c.id}`} download aria-label={`${c.content.fullName} belgesini indir`}>PDF indir</a>
                          <details>
                            <summary className="min-h-11 cursor-pointer py-2" aria-label={`${c.content.fullName} belgesini iptal et`}>İptal et</summary>
                            <ActionForm action={revokeCertificateAction}><input type="hidden" name="certificateId" value={c.id} /><Field label="İptal gerekçesi" name="reason" required minLength={3} maxLength={300} hint="Belge sahibi görür." /><ConfirmButton question="Belge geçersiz olsun mu?">Belgeyi iptal et</ConfirmButton></ActionForm>
                          </details>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </section>
        );
      })}
    </div>
  );
}
