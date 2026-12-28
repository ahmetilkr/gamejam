import { and, asc, eq, notInArray } from "drizzle-orm";
import { z } from "zod";
import type { Database, Transaction } from "@/db/client";
import { applicationAnswers, formFields } from "@/db/schema";
import { AppError, FieldErrors } from "@/lib/errors";
import { writeAudit } from "../audit/audit-log";
import { authorize, type Actor } from "../auth/authorization";
import { lockEditableEvent } from "../events/event-guard";

export type FormField = typeof formFields.$inferSelect;
export type FieldType = FormField["type"];

/** Hazır isteğe bağlı alanlar; cevapları başvurunun kendi sütunlarında durur. Silinemez, gizlenebilir. */
export const BUILT_IN_FIELDS = {
  github_url: { column: "githubUrl", label: "GitHub adresi", type: "url" },
  portfolio_url: { column: "portfolioUrl", label: "Portfolyo adresi", type: "url" },
  experience: { column: "experience", label: "Önceki oyun geliştirme deneyimin", type: "long_text" },
  tools: { column: "tools", label: "Bildiğin teknoloji ve araçlar", type: "long_text" },
  motivation: { column: "motivation", label: "Neden katılmak istiyorsun?", type: "long_text" },
} as const;
export type BuiltInKey = keyof typeof BUILT_IN_FIELDS;
export const isBuiltIn = (key: string): key is BuiltInKey => Object.hasOwn(BUILT_IN_FIELDS, key);

export const defaultFormFields = (eventId: string) =>
  Object.entries(BUILT_IN_FIELDS).map(([key, { label, type }], i) => ({ eventId, key, label, type, position: i + 1 }));

/** Organizatörün ekleyebileceği türler. */
export const CUSTOM_FIELD_TYPES = {
  short_text: "Kısa metin", long_text: "Uzun metin", number: "Sayı", date: "Tarih", url: "Bağlantı",
  single_choice: "Tek seçim", multiple_choice: "Çoklu seçim", checkbox: "Onay kutusu",
} as const satisfies Partial<Record<FieldType, string>>;
export const hasOptions = (type: FieldType) => type === "single_choice" || type === "multiple_choice";

export const listFormFields = (db: Database | Transaction, eventId: string, options: { onlyVisible: boolean }) =>
  db.select().from(formFields).where(and(eq(formFields.eventId, eventId), options.onlyVisible ? eq(formFields.isVisible, true) : undefined))
    .orderBy(asc(formFields.position), asc(formFields.createdAt));

export type FieldInput = {
  id: string | null; label: string; type: FieldType; isRequired: boolean; isVisible: boolean; options: string[];
};

/** Formun tamamını kaydeder; sıra, dizideki sıradır. */
export async function saveFormFields(db: Database, actor: Actor, eventId: string, fields: FieldInput[]) {
  authorize(actor, "event.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const existing = await listFormFields(tx, eventId, { onlyVisible: false });
    const keep = fields.flatMap((f) => f.id ?? []);
    if (keep.some((id) => !existing.some((e) => e.id === id))) throw new AppError("NOT_FOUND", "Alan bulunamadı. Sayfayı yenile.");
    const removed = existing.filter((e) => !keep.includes(e.id));
    if (removed.some((r) => isBuiltIn(r.key))) throw new AppError("CONFLICT", "Hazır alanlar silinemez, gizlenebilir.");
    for (const field of removed) {
      if (await tx.$count(applicationAnswers, eq(applicationAnswers.formFieldId, field.id))) {
        throw new AppError("CONFLICT", `"${field.label}" alanına cevap verilmiş. Silmek yerine gizle.`);
      }
    }
    if (removed.length) {
      await tx.delete(formFields).where(and(eq(formFields.eventId, eventId), notInArray(formFields.id, keep.length ? keep : [crypto.randomUUID()])));
    }
    for (const [index, field] of fields.entries()) {
      const before = existing.find((e) => e.id === field.id);
      const options = hasOptions(field.type) ? field.options : [];
      if (hasOptions(field.type) && options.length < 2) throw new AppError("INVALID_INPUT", `"${field.label}" için en az iki seçenek yaz.`);
      const values = { label: field.label, isRequired: field.isRequired, isVisible: field.isVisible, options, position: index + 1 };
      if (!before) {
        await tx.insert(formFields).values({ eventId, key: `alan_${crypto.randomUUID().slice(0, 8)}`, type: field.type, ...values });
        continue;
      }
      if (before.type !== field.type) throw new AppError("CONFLICT", `"${field.label}" alanının türü sonradan değiştirilemez.`);
      await tx.update(formFields).set(values).where(eq(formFields.id, before.id));
    }
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "event.form_updated", targetTable: "form_fields", changes: { count: fields.length } });
  });
}

const text = (max: number) => z.string().trim().max(max, `En fazla ${max} karakter yaz.`);
function answerSchema({ type, options }: FormField): z.ZodType {
  switch (type) {
    case "short_text": return text(200);
    case "long_text": return text(3000);
    case "number": return z.coerce.number("Sayı yaz.").min(-1e9).max(1e9);
    case "date": return z.iso.date("Tarih seç.");
    // Yalnızca http(s): "javascript:" gibi adresler organizatörün ekranında bağlantı olur.
    case "url": return z.url({ protocol: /^https?$/, hostname: z.regexes.domain, error: "https:// ile başlayan bir adres yaz." }).max(300, "En fazla 300 karakter yaz.");
    case "single_choice": return z.enum(options as [string, ...string[]], "Listeden seç.");
    case "multiple_choice": return z.array(z.enum(options as [string, ...string[]], "Listeden seç.")).max(options.length);
    case "checkbox": return z.literal("on").transform(() => true);
    case "file": return z.never();
  }
}

export const answerInputName = (field: Pick<FormField, "id">) => `alan_${field.id}`;
const isEmpty = (value: unknown) => value === undefined || value === "" || (Array.isArray(value) && value.length === 0);

/** Görünen alanları tanımlarına göre doğrular; gizli veya tanımsız alanla gelen değer yok sayılır. */
export function parseAnswers(fields: FormField[], raw: Record<string, unknown>) {
  const errors: Record<string, string> = {};
  const columns: Partial<Record<(typeof BUILT_IN_FIELDS)[BuiltInKey]["column"], string | null>> = {};
  const answers: { formFieldId: string; value: unknown }[] = [];
  for (const field of fields.filter((f) => f.isVisible)) {
    const name = answerInputName(field);
    const value = raw[name];
    if (isEmpty(value)) {
      if (field.isRequired) errors[name] = "Bu alan zorunlu.";
      else if (isBuiltIn(field.key)) columns[BUILT_IN_FIELDS[field.key].column] = null;
      continue;
    }
    const parsed = answerSchema(field).safeParse(value);
    if (!parsed.success) errors[name] = parsed.error.issues[0].message;
    else if (isBuiltIn(field.key)) columns[BUILT_IN_FIELDS[field.key].column] = parsed.data as string;
    else answers.push({ formFieldId: field.id, value: parsed.data });
  }
  if (Object.keys(errors).length) throw new FieldErrors(errors);
  return { columns, answers };
}
