"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { selectionOutcome } from "@/db/schema";
import { getEnv } from "@/env";
import { idField } from "@/lib/form-schemas";
import { jsonRows } from "@/lib/json-field";
import { announceSelection, buildSelectionList, decideManually } from "@/modules/admissions/selection";
import { saveSelectionCriteria } from "@/modules/applications/criteria";
import { saveReview, setStudentVerified } from "@/modules/applications/evaluation";
import { CUSTOM_FIELD_TYPES, saveFormFields } from "@/modules/applications/form-fields";
import { requestGithubProfile } from "@/modules/applications/github";
import { retryFailedEmails } from "@/modules/email/outbox";
import { EMAIL_TEMPLATES, saveTemplate, type TemplateKey } from "@/modules/email/templates";
import { memberAction } from "@/server/action";

const refresh = () => revalidatePath("/", "layout");
const rowId = z.uuid().nullable();
const eventOnly = z.object({ eventId: idField });
const fieldTypes = Object.keys(CUSTOM_FIELD_TYPES) as [keyof typeof CUSTOM_FIELD_TYPES, ...(keyof typeof CUSTOM_FIELD_TYPES)[]];

export const saveFormFieldsAction = memberAction(
  eventOnly.extend({
    fields: jsonRows(z.object({
      id: rowId, label: z.string().trim().min(2, "Her alana en az 2 karakterlik ad yaz.").max(200), type: z.enum(fieldTypes), isRequired: z.boolean(), isVisible: z.boolean(),
      options: z.string().max(3000).transform((v) => [...new Set(v.split("\n").map((o) => o.trim()).filter(Boolean))]).pipe(z.array(z.string().max(100)).max(50)),
    })),
  }),
  async ({ eventId, fields }, actor) => { await saveFormFields(getDb(), actor, eventId, fields); refresh(); return "Başvuru formu kaydedildi."; },
);

const number = z.coerce.number("Puan ve ağırlıkları sayı olarak yaz.").min(-1000).max(1000);
const criteriaRows = jsonRows(z.object({ id: rowId, name: z.string().trim().min(2, "Her kritere ad yaz.").max(100), minScore: number, maxScore: number, weight: number }), 20);
export const saveSelectionCriteriaAction = memberAction(eventOnly.extend({ criteria: criteriaRows }), async ({ eventId, criteria }, actor) => {
  await saveSelectionCriteria(getDb(), actor, eventId, criteria);
  refresh();
  return "Değerlendirme kriterleri kaydedildi.";
});

export const saveReviewAction = memberAction(
  z.looseObject({ applicationId: idField, note: z.string().trim().max(3000, "En fazla 3000 karakter yaz.").transform((v) => v || null) }),
  async ({ applicationId, note, ...rest }, actor) => {
    const scores = Object.fromEntries(Object.entries(rest).filter(([key, value]) => key.startsWith("puan_") && value !== "")
      .map(([key, value]) => [key.slice(5), Number(String(value).replace(",", "."))]));
    await saveReview(getDb(), actor, applicationId, { scores, note });
    refresh();
    return "Değerlendirmen kaydedildi.";
  },
);

export const setStudentVerifiedAction = memberAction(z.object({ applicationId: idField, verified: z.enum(["yes", "no"]) }), async ({ applicationId, verified }, actor) => {
  await setStudentVerified(getDb(), actor, applicationId, verified === "yes");
  refresh();
  return verified === "yes" ? "Öğrencilik onaylandı." : "Onay kaldırıldı.";
});

export const requestGithubAction = memberAction(z.object({ applicationId: idField }), async ({ applicationId }, actor) => {
  await requestGithubProfile(getDb(), actor, applicationId);
  return "GitHub bilgisi isteniyor. Birkaç saniye sonra sayfayı yenile.";
});

export const buildListAction = memberAction(
  eventOnly.extend({ category: z.enum(["programmer", "designer"]), waitlistSize: z.coerce.number("Sayı yaz.").int().min(0).max(1000) }),
  async ({ eventId, category, waitlistSize }, actor) => {
    const { selected, waitlisted, total } = await buildSelectionList(getDb(), actor, eventId, category, waitlistSize);
    refresh();
    return `${total} aday sıralandı: ${selected} asil, ${waitlisted} yedek.`;
  },
);

export const announceSelectionAction = memberAction(eventOnly, async ({ eventId }, actor) => {
  const count = await announceSelection(getDb(), actor, eventId, getEnv().APP_URL);
  refresh();
  return `Sonuçlar duyuruldu, ${count} davet kuyruğa alındı.`;
});

export const decideManuallyAction = memberAction(
  z.object({ applicationId: idField, outcome: z.enum(selectionOutcome.enumValues, "Karar seç."), reason: z.string().trim().min(5, "Gerekçeyi yaz.").max(1000) }),
  async ({ applicationId, ...input }, actor) => { await decideManually(getDb(), actor, applicationId, input, getEnv().APP_URL); refresh(); return "Karar kaydedildi."; },
);

export const retryEmailsAction = memberAction(eventOnly.extend({ emailId: idField.optional() }), async ({ eventId, emailId }, actor) => {
  const count = await retryFailedEmails(getDb(), actor, eventId, emailId ?? null);
  refresh();
  return `${count} ileti yeniden sıraya alındı.`;
});

const templateKey = z.enum(Object.keys(EMAIL_TEMPLATES) as [TemplateKey, ...TemplateKey[]]);
const templateScope = z.literal("").transform(() => null).or(idField);
export const saveTemplateAction = memberAction(
  z.object({ eventId: templateScope, key: templateKey, subject: z.string().trim().min(3, "Konu yaz.").max(200), body: z.string().trim().min(5, "Metin yaz.").max(5000) }),
  async ({ eventId, ...input }, actor) => { await saveTemplate(getDb(), actor, eventId, input); refresh(); return "E-posta metni kaydedildi."; },
);
export const resetTemplateAction = memberAction(z.object({ eventId: templateScope, key: templateKey }), async ({ eventId, key }, actor) => {
  await saveTemplate(getDb(), actor, eventId, { key, reset: true });
  refresh();
  return "Hazır metne dönüldü.";
});
