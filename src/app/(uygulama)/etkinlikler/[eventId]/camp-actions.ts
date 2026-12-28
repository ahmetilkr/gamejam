"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { attendanceStatus, payUnit, trainingMaterialType, trainingStaffRole } from "@/db/schema";
import { getEnv } from "@/env";
import { dateField, dateTimeField, moneyField, optionalId, optionalText, optionalUrl, requiredText, wholeNumber } from "@/lib/form-parts";
import { idField } from "@/lib/form-schemas";
import { saveAttendance, type AttendanceStatus } from "@/modules/attendance/attendance";
import { adjustEarning, advanceEarning, approveMinutes, reportMinutes, savePayRate } from "@/modules/payroll/payroll";
import { addMaterial, answerQuestion, askQuestion, removeMaterial, saveFeedback } from "@/modules/trainings/content";
import { cancelSession, deleteTraining, saveSession, saveTraining } from "@/modules/trainings/program";
import { memberAction } from "@/server/action";

const refresh = () => revalidatePath("/", "layout");
const minutes = wholeNumber(1, 1440);

/** Seçilen kişiler "rol:kişi" biçiminde gelir. */
const staffList = z.array(z.string().regex(/^(instructor|assistant_instructor):[0-9a-f-]{36}$/)).max(50).default([])
  .transform((list) => list.map((v) => { const [role, userId] = v.split(":"); return { role: role as "instructor" | "assistant_instructor", userId }; }));
export const saveTrainingAction = memberAction(
  z.object({ eventId: idField, trainingId: optionalId, title: requiredText(3, 150), description: optionalText(5000), staff: staffList }),
  async ({ eventId, trainingId, ...input }, actor) => {
    const training = await saveTraining(getDb(), actor, eventId, trainingId, input);
    refresh();
    if (!trainingId) redirect(`/etkinlikler/${eventId}/egitimler/${training.id}`);
    return "Eğitim kaydedildi.";
  },
);
export const deleteTrainingAction = memberAction(z.object({ eventId: idField, trainingId: idField }), async ({ eventId, trainingId }, actor) => {
  await deleteTraining(getDb(), actor, trainingId);
  refresh();
  redirect(`/etkinlikler/${eventId}/egitimler`);
});
export const saveSessionAction = memberAction(
  z.object({ trainingId: idField, sessionId: optionalId, startsAt: dateTimeField, plannedMinutes: minutes, location: optionalText(200) }),
  async ({ trainingId, sessionId, ...input }, actor) => { await saveSession(getDb(), actor, trainingId, sessionId, input, getEnv().APP_URL); refresh(); return "Oturum kaydedildi."; },
);
export const cancelSessionAction = memberAction(z.object({ sessionId: idField }), async ({ sessionId }, actor) => {
  await cancelSession(getDb(), actor, sessionId, getEnv().APP_URL);
  refresh();
  return "Oturum iptal edildi, katılımcılara bildirildi.";
});

export const addMaterialAction = memberAction(
  z.object({
    trainingId: idField, type: z.enum(trainingMaterialType.enumValues, "Tür seç."), title: requiredText(2, 150), body: optionalText(20000), url: optionalUrl,
    fileToken: z.string().max(100).transform((v) => v || null),
  }),
  async ({ trainingId, ...input }, actor) => { await addMaterial(getDb(), actor, trainingId, input); refresh(); return "Materyal eklendi."; },
);
export const removeMaterialAction = memberAction(z.object({ materialId: idField }), async ({ materialId }, actor) => { await removeMaterial(getDb(), actor, materialId); refresh(); return "Materyal silindi."; });
export const askQuestionAction = memberAction(z.object({ trainingId: idField, body: requiredText(3, 2000) }), async ({ trainingId, body }, actor) => {
  await askQuestion(getDb(), actor, trainingId, body);
  refresh();
  return "Sorun eğitmene iletildi.";
});
export const answerQuestionAction = memberAction(z.object({ questionId: idField, body: requiredText(1, 3000) }), async ({ questionId, body }, actor) => {
  await answerQuestion(getDb(), actor, questionId, body);
  refresh();
  return "Cevabın eklendi.";
});
export const saveFeedbackAction = memberAction(z.object({ trainingId: idField, rating: wholeNumber(1, 5), comment: optionalText(2000) }), async ({ trainingId, ...input }, actor) => {
  await saveFeedback(getDb(), actor, trainingId, input);
  refresh();
  return "Değerlendirmen kaydedildi.";
});

export const saveAttendanceAction = memberAction(z.looseObject({ sessionId: idField, reason: optionalText(500) }), async ({ sessionId, reason, ...rest }, actor) => {
  const statuses: Record<string, AttendanceStatus> = {};
  for (const [key, value] of Object.entries(rest)) {
    const status = attendanceStatus.enumValues.find((s) => s === value);
    if (key.startsWith("durum_") && status && idField.safeParse(key.slice(6)).success) statuses[key.slice(6)] = status;
  }
  const { added, changed } = await saveAttendance(getDb(), actor, sessionId, { statuses, reason });
  refresh();
  return `Yoklama kaydedildi: ${added} yeni, ${changed} değişiklik.`;
});

export const savePayRateAction = memberAction(
  z.object({
    eventId: idField, person: z.string().regex(/^(instructor|assistant_instructor):[0-9a-f-]{36}$/, "Kişi seç."), trainingId: optionalId, unit: z.enum(payUnit.enumValues), unitRate: moneyField, validFrom: dateField,
  }),
  async ({ eventId, person, ...input }, actor) => {
    const [role, userId] = person.split(":");
    await savePayRate(getDb(), actor, eventId, { ...input, userId, role: z.enum(trainingStaffRole.enumValues).parse(role) });
    refresh();
    return "Tarife kaydedildi.";
  },
);
export const reportMinutesAction = memberAction(z.object({ sessionId: idField, minutes: wholeNumber(0, 1440) }), async (input, actor) => {
  await reportMinutes(getDb(), actor, input.sessionId, input.minutes);
  refresh();
  return "Süren kaydedildi, onay bekliyor.";
});
export const approveMinutesAction = memberAction(z.object({ sessionId: idField, userId: idField, minutes: wholeNumber(0, 1440) }), async (input, actor) => {
  await approveMinutes(getDb(), actor, input);
  refresh();
  return "Süre onaylandı, hakediş hesaplandı.";
});
export const approveEarningAction = memberAction(z.object({ earningId: idField }), async ({ earningId }, actor) => { await advanceEarning(getDb(), actor, earningId, { to: "approved" }); refresh(); return "Hakediş onaylandı."; });
export const payEarningAction = memberAction(z.object({ earningId: idField, paidAt: dateField, note: optionalText(500) }), async ({ earningId, ...input }, actor) => {
  await advanceEarning(getDb(), actor, earningId, { to: "paid", ...input });
  refresh();
  return "Ödeme kaydedildi.";
});
export const adjustEarningAction = memberAction(z.object({ earningId: idField, minutes: wholeNumber(0, 1440), reason: requiredText(5, 500) }), async ({ earningId, ...input }, actor) => {
  await adjustEarning(getDb(), actor, earningId, input);
  refresh();
  return "Düzeltme kaydedildi.";
});
