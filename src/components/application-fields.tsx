import Link from "next/link";
import type { ReactNode } from "react";
import { answerInputName, BUILT_IN_FIELDS, isBuiltIn, type FormField } from "@/modules/applications/form-fields";
import type { ApplicationRow } from "@/modules/applications/evaluation";
import { gradeLabel } from "@/lib/labels";
import styles from "./application/application.module.css";
import { RoleField } from "./application/role-field";
import { FileField } from "./file-field";
import { CheckboxField, Field, SelectField, TextAreaField } from "./form";

type Faculties = { name: string; departments: { id: string; name: string }[] }[];
const gradeOptions = [1, 2, 3, 4, 5, 6, 0].map((g) => ({ value: String(g), label: gradeLabel(g) }));

function DynamicField({ field, value }: { field: FormField; value: unknown }) {
  const name = answerInputName(field);
  const label = field.isRequired ? field.label : `${field.label} (isteğe bağlı)`;
  const text = value == null ? undefined : String(value);
  switch (field.type) {
    case "long_text": return <TextAreaField label={label} name={name} required={field.isRequired} defaultValue={text} maxLength={3000} rows={4} />;
    case "single_choice": return <SelectField label={label} name={name} required={field.isRequired} defaultValue={text} options={field.options.map((o) => ({ value: o, label: o }))} />;
    case "multiple_choice": return (
      <fieldset>
        <legend className="mb-1 font-medium">{label}</legend>
        {field.options.map((o) => <CheckboxField key={o} label={o} name={`${name}[]`} value={o} defaultChecked={Array.isArray(value) && value.includes(o)} />)}
      </fieldset>
    );
    case "checkbox": return <CheckboxField label={label} name={name} required={field.isRequired} defaultChecked={value === true} />;
    default: return (
      <Field label={label} name={name} required={field.isRequired} defaultValue={text} maxLength={300} step={field.type === "number" ? "any" : undefined}
        type={field.type === "short_text" ? "text" : field.type} placeholder={field.type === "url" ? "https://" : undefined} />
    );
  }
}

/** Başvuru ve güncelleme ekranlarının ortak alanları. */
export function ApplicationFields({ eventId, faculties, fields, application, answers = [], transcriptName, characterPicker }: {
  eventId: string; faculties: Faculties; fields: FormField[]; application?: ApplicationRow; answers?: { formFieldId: string; value: unknown }[]; transcriptName?: string | null;
  /** Yalnızca başvuru sayfasında, rolden sonra gelir. */
  characterPicker?: ReactNode;
}) {
  const valueOf = (field: FormField) => isBuiltIn(field.key) ? application?.[BUILT_IN_FIELDS[field.key].column] : answers.find((a) => a.formFieldId === field.id)?.value;
  return (
    <>
      <RoleField defaultValue={application?.category} />
      {characterPicker}
      <fieldset className={styles.fields}>
        <legend>Kişisel bilgiler</legend>
        <Field label="Ad soyad" name="fullName" autoComplete="name" required minLength={2} maxLength={120} defaultValue={application?.fullName} />
        {!application && <div className={styles.half}><Field label="Öğrenci numarası" name="studentNo" required minLength={5} maxLength={20} inputMode="numeric" autoComplete="off" /></div>}
        <div className={application ? undefined : styles.half}><Field label="Telefon" name="phone" type="tel" autoComplete="tel" required minLength={10} maxLength={20} defaultValue={application?.phone} placeholder="05xx xxx xx xx" /></div>
        {!application && <Field label="Üniversite e-postası" name="email" type="email" autoComplete="email" required hint="Doğrulama bağlantısı bu adrese gelir." />}
      </fieldset>
      <fieldset className={styles.fields}>
        <legend>Öğrenim bilgileri</legend>
        <SelectField label="Fakülte veya yüksekokul ve bölüm" name="departmentId" required defaultValue={application?.departmentId}
          options={faculties.flatMap((f) => f.departments.map((d) => ({ value: d.id, label: d.name, group: f.name })))} />
        <div className={styles.half}><SelectField label="Sınıf" name="gradeYear" required options={gradeOptions} defaultValue={application ? String(application.gradeYear) : undefined} /></div>
        <div className={styles.half}><Field label="Genel not ortalaması (4 üzerinden)" name="gpa" required inputMode="decimal" maxLength={4} pattern="[0-4]([.,][0-9]{1,2})?" title="0 ile 4 arasında bir sayı yaz. Örnek: 2,85" defaultValue={application?.gpa ?? undefined} /></div>
        <FileField label={application ? "Yeni transkript (isteğe bağlı)" : "Transkript"} name="transcriptToken" purpose="transcript" eventId={eventId} accept=".pdf" required={!application}
          hint={transcriptName ? `Kayıtlı dosya: ${transcriptName}. Yenisini yüklersen eskisi silinir. PDF, en fazla 10 MB.` : "PDF, en fazla 10 MB. Yalnızca organizatörler görür."} />
      </fieldset>
      {fields.length > 0 && (
        <fieldset className={styles.fields}>
          <legend>Seni tanıyalım</legend>
          {fields.map((f) => <DynamicField key={f.id} field={f} value={valueOf(f)} />)}
        </fieldset>
      )}
      {!application && (
        <CheckboxField name="privacy" required label={<><Link href="/aydinlatma-metni" className="link" target="_blank">Aydınlatma metnini</Link> okudum.</>} />
      )}
    </>
  );
}
