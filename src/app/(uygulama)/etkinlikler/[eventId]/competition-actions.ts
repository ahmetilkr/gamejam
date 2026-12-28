"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { taskStatus } from "@/db/schema";
import { getEnv } from "@/env";
import { criteriaRows } from "@/lib/criteria-rows";
import { dateTimeField, optionalId, optionalText, optionalUrl, requiredText, wholeNumber } from "@/lib/form-parts";
import { idField } from "@/lib/form-schemas";
import { parseIstanbul } from "@/lib/istanbul-time";
import { jsonRows } from "@/lib/json-field";
import { addScreenshot, chooseFinalVersion, removeScreenshot, saveGameDetails, setGamePublished, submitVersion } from "@/modules/games/games";
import { findHtml5Root } from "@/modules/games/html5";
import { getStorage } from "@/modules/files/storage";
import { extendDeadline, saveJamTopic } from "@/modules/jam/jam";
import { openSupportRequest, replySupport, resolveSupport } from "@/modules/jam/support";
import { reopenEvaluation, saveEvaluation, setJuryDueDate } from "@/modules/jury/evaluations";
import { saveJuryCriteria } from "@/modules/jury/jury-criteria";
import { calculateResults, clearResults, saveAwards, scheduleResults } from "@/modules/jury/results";
import { withdrawParticipant } from "@/modules/participants/withdraw";
import { saveInputTypes, saveOwnInputs } from "@/modules/teams/creative-inputs";
import { applyTeams, createTeam, dissolveTeams, moveMember, previewTeams } from "@/modules/teams/generation";
import { addDevlog, deleteTask, saveTask, updateTeam } from "@/modules/teams/workspace";
import { setVoteWindow } from "@/modules/voting/votes";
import { memberAction } from "@/server/action";

const refresh = () => revalidatePath("/", "layout");
const eventOnly = z.object({ eventId: idField });
const teamOnly = z.object({ teamId: idField });
const reason = requiredText(3, 500);
const token = z.string().max(100).optional().transform((v) => v || null);
const checkbox = z.literal("on").optional().transform(Boolean);
const optionalDateTime = z.string().regex(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})?$/, "Tarih ve saat seç.").transform((v) => (v ? parseIstanbul(v) : null));
/** Öneki verilen dinamik alanları kimliğe göre toplar. */
const collect = (values: Record<string, unknown>, prefix: string) => Object.fromEntries(Object.entries(values)
  .flatMap(([key, value]) => (key.startsWith(prefix) && typeof value === "string" ? [[key.slice(prefix.length), value.trim()]] : [])));

export const saveInputTypesAction = memberAction(
  eventOnly.extend({ concept: wholeNumber(0, 5), color: wholeNumber(0, 5), sentence: wholeNumber(0, 5), dueAt: dateTimeField }),
  async ({ eventId, dueAt, ...counts }, actor) => { await saveInputTypes(getDb(), actor, eventId, { counts, dueAt }); refresh(); return "Girdi ayarları kaydedildi."; },
);
export const saveOwnInputsAction = memberAction(z.looseObject({ eventId: idField }), async ({ eventId, ...rest }, actor) => {
  const answers = Object.fromEntries(Object.entries(rest).filter((e): e is [string, string] => e[0].startsWith("girdi_") && typeof e[1] === "string"));
  await saveOwnInputs(getDb(), actor, eventId, answers);
  refresh();
  return "Girdilerin kaydedildi.";
});

export const previewTeamsAction = memberAction(eventOnly, async ({ eventId }, actor) => { await previewTeams(getDb(), actor, eventId); refresh(); return "Ön izleme hazır."; });
export const applyTeamsAction = memberAction(z.object({ generationId: idField }), async ({ generationId }, actor) => { await applyTeams(getDb(), actor, generationId); refresh(); return "Takımlar kuruldu, üyelere bildirildi."; });
export const dissolveTeamsAction = memberAction(eventOnly, async ({ eventId }, actor) => { await dissolveTeams(getDb(), actor, eventId); refresh(); return "Takımlar dağıtıldı."; });
export const createTeamAction = memberAction(eventOnly.extend({ name: requiredText(2, 60) }), async ({ eventId, name }, actor) => { await createTeam(getDb(), actor, eventId, name); refresh(); return "Takım eklendi."; });
export const moveMemberAction = memberAction(eventOnly.extend({ participantId: idField, teamId: optionalId, reason }), async ({ eventId, ...input }, actor) => {
  await moveMember(getDb(), actor, eventId, input);
  refresh();
  return "Takım değişikliği kaydedildi.";
});
export const withdrawAction = memberAction(z.object({ participantId: idField, reason }), async ({ participantId, reason: why }, actor) => {
  await withdrawParticipant(getDb(), actor, participantId, why, getEnv().APP_URL);
  refresh();
  return "Ayrılma kaydedildi.";
});

export const updateTeamAction = memberAction(
  teamOnly.extend({ name: requiredText(2, 60), profile: optionalText(3000), repositoryUrl: optionalUrl, logoToken: token, removeLogo: checkbox }),
  async ({ teamId, ...input }, actor) => { await updateTeam(getDb(), actor, teamId, input); refresh(); return "Takım bilgileri kaydedildi."; },
);
export const saveTaskAction = memberAction(teamOnly.extend({ taskId: optionalId, title: requiredText(2, 200), assigneeId: optionalId, status: z.enum(taskStatus.enumValues) }), async ({ teamId, ...input }, actor) => {
  await saveTask(getDb(), actor, teamId, input);
  refresh();
  return "Görev kaydedildi.";
});
export const deleteTaskAction = memberAction(z.object({ taskId: idField }), async ({ taskId }, actor) => { await deleteTask(getDb(), actor, taskId); refresh(); return "Görev silindi."; });
export const addDevlogAction = memberAction(teamOnly.extend({ body: requiredText(2, 5000) }), async ({ teamId, body }, actor) => { await addDevlog(getDb(), actor, teamId, body); refresh(); return "Günlüğe eklendi."; });

export const openSupportAction = memberAction(teamOnly.extend({ subject: requiredText(3, 150), body: requiredText(3, 4000) }), async ({ teamId, ...input }, actor) => { await openSupportRequest(getDb(), actor, teamId, input); refresh(); return "Destek talebin eğitmenlere iletildi."; });
export const replySupportAction = memberAction(z.object({ requestId: idField, body: requiredText(1, 4000) }), async ({ requestId, body }, actor) => { await replySupport(getDb(), actor, requestId, body); refresh(); return "Mesaj gönderildi."; });
export const resolveSupportAction = memberAction(z.object({ requestId: idField }), async ({ requestId }, actor) => { await resolveSupport(getDb(), actor, requestId); refresh(); return "Talep çözüldü olarak işaretlendi."; });

export const saveTopicAction = memberAction(eventOnly.extend({ topic: requiredText(2, 500), revealAt: dateTimeField }), async ({ eventId, ...input }, actor) => { await saveJamTopic(getDb(), actor, eventId, input); refresh(); return "Tema kaydedildi, zamanı gelince açıklanacak."; });
export const extendDeadlineAction = memberAction(eventOnly.extend({ teamId: optionalId, newDeadline: dateTimeField, reason }), async ({ eventId, ...input }, actor) => { await extendDeadline(getDb(), actor, eventId, input); refresh(); return "Süre uzatıldı, takımlara bildirildi."; });

export const saveGameAction = memberAction(
  z.looseObject({
    teamId: idField, name: requiredText(2, 100), description: requiredText(10, 5000), genre: requiredText(2, 60), engine: requiredText(2, 60),
    technologies: z.string().max(500).transform((v) => [...new Set(v.split(",").map((t) => t.trim()).filter(Boolean))].slice(0, 20)),
    videoUrl: optionalUrl, repositoryUrl: optionalUrl, howToPlay: requiredText(3, 3000), coverToken: token,
  }),
  async ({ teamId, name, description, genre, engine, technologies, videoUrl, repositoryUrl, howToPlay, coverToken, ...rest }, actor) => {
    const credits = Object.entries(collect(rest, "katki_")).filter(([id, text]) => text && idField.safeParse(id).success).map(([participantId, contribution]) => ({ participantId, contribution: String(contribution).slice(0, 200) }));
    await saveGameDetails(getDb(), actor, teamId, { name, description, genre, engine, technologies, videoUrl, repositoryUrl, howToPlay, coverToken, credits });
    refresh();
    return "Oyun bilgileri kaydedildi.";
  },
);
export const addScreenshotAction = memberAction(teamOnly.extend({ token: z.string().min(1, "Görsel seç.").max(100), caption: optionalText(150) }), async ({ teamId, ...input }, actor) => { await addScreenshot(getDb(), actor, teamId, input); refresh(); return "Görsel eklendi."; });
export const removeScreenshotAction = memberAction(teamOnly.extend({ mediaId: idField }), async ({ teamId, mediaId }, actor) => { await removeScreenshot(getDb(), actor, teamId, mediaId); refresh(); return "Görsel silindi."; });
export const submitVersionAction = memberAction(
  teamOnly.extend({ fileToken: token, url: optionalUrl, isHtml5: checkbox, note: optionalText(1000) }),
  async ({ teamId, ...input }, actor) => {
    const { versionNo } = await submitVersion(getDb(), actor, teamId, input, async (key) => findHtml5Root(await getStorage().localPath(key)));
    refresh();
    return `${versionNo}. sürüm teslim edildi.`;
  },
);
export const chooseVersionAction = memberAction(teamOnly.extend({ versionId: idField }), async ({ teamId, versionId }, actor) => { await chooseFinalVersion(getDb(), actor, teamId, versionId); refresh(); return "Jürinin göreceği sürüm değişti."; });
export const publishGameAction = memberAction(z.object({ gameId: idField, publish: z.enum(["yes", "no"]) }), async ({ gameId, publish }, actor) => {
  await setGamePublished(getDb(), actor, gameId, publish === "yes");
  refresh();
  return publish === "yes" ? "Oyun yayınlandı." : "Oyun yayından kaldırıldı.";
});

export const saveJuryCriteriaAction = memberAction(eventOnly.extend({ criteria: criteriaRows }), async ({ eventId, criteria }, actor) => { await saveJuryCriteria(getDb(), actor, eventId, criteria); refresh(); return "Jüri kriterleri kaydedildi."; });
export const saveEvaluationAction = memberAction(z.looseObject({ gameId: idField, feedback: optionalText(5000), intent: z.enum(["draft", "submit"]) }), async ({ gameId, feedback, intent, ...rest }, actor) => {
  const scores = Object.fromEntries(Object.entries(collect(rest, "puan_")).filter(([, v]) => v !== "").map(([id, v]) => [id, Number(String(v).replace(",", "."))]));
  await saveEvaluation(getDb(), actor, gameId, { scores, feedback, submit: intent === "submit" });
  refresh();
  return intent === "submit" ? "Değerlendirmen gönderildi." : "Taslak kaydedildi.";
});
export const reopenEvaluationAction = memberAction(z.object({ evaluationId: idField, reason }), async ({ evaluationId, reason: why }, actor) => { await reopenEvaluation(getDb(), actor, evaluationId, why); refresh(); return "Değerlendirme yeniden açıldı."; });
export const setJuryDueAction = memberAction(eventOnly.extend({ juryDueAt: optionalDateTime }), async ({ eventId, juryDueAt }, actor) => { await setJuryDueDate(getDb(), actor, eventId, juryDueAt); refresh(); return "Son gün kaydedildi."; });
export const setVoteWindowAction = memberAction(
  eventOnly.extend({ startsAt: optionalDateTime, endsAt: optionalDateTime }).refine((v) => Boolean(v.startsAt) === Boolean(v.endsAt), { path: ["endsAt"], message: "Başlangıç ve bitişi birlikte gir." }),
  async ({ eventId, startsAt, endsAt }, actor) => { await setVoteWindow(getDb(), actor, eventId, startsAt && endsAt ? { startsAt, endsAt } : null); refresh(); return "Oylama tarihleri kaydedildi."; },
);
export const calculateResultsAction = memberAction(eventOnly.extend({ allowMissing: checkbox }), async ({ eventId, allowMissing }, actor) => { await calculateResults(getDb(), actor, eventId, { allowMissing }); refresh(); return "Sonuçlar hesaplandı. Henüz kimse göremez."; });
export const clearResultsAction = memberAction(eventOnly, async ({ eventId }, actor) => { await clearResults(getDb(), actor, eventId); refresh(); return "Sonuçlar geri alındı, puanlama açıldı."; });
export const scheduleResultsAction = memberAction(eventOnly.extend({ at: optionalDateTime }), async ({ eventId, at }, actor) => { await scheduleResults(getDb(), actor, eventId, at ?? new Date()); refresh(); return at ? "Açıklama zamanı kaydedildi." : "Sonuçlar açıklandı."; });
export const saveAwardsAction = memberAction(
  eventOnly.extend({ awards: jsonRows(z.object({ category: z.string().trim().min(2, "Her ödüle ad yaz.").max(100), gameId: z.uuid("Her ödüle oyun seç."), rank: wholeNumber(1, 100) }), 100) }),
  async ({ eventId, awards }, actor) => { await saveAwards(getDb(), actor, eventId, awards); refresh(); return "Ödüller kaydedildi."; },
);
