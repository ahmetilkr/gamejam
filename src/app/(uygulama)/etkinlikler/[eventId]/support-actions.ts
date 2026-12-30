"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { budgetDirection, eventRole, mealType, mediaVisibility, supportKind, taskStatus } from "@/db/schema";
import { dateTimeField, moneyField, optionalId, optionalText, optionalUrl, requiredText, wholeNumber } from "@/lib/form-parts";
import { idField } from "@/lib/form-schemas";
import { parseIstanbul } from "@/lib/istanbul-time";
import { deleteAnnouncement, saveAnnouncement } from "@/modules/announcements/announcements";
import { CERTIFICATE_TYPE_KEYS, issueCertificates, replaceCertificate, revokeCertificate, saveCertificateTemplate, type CertificateType } from "@/modules/certificates/certificates";
import { addComment, createPost, deletePost, hideComment, moderatePost, reportPost, saveAlbum, toggleLike } from "@/modules/media/media";
import { deleteBudgetEntry, deleteMeal, saveBudgetEntry, saveMeal } from "@/modules/resources/budget";
import { allocate, deleteOrganizerTask, deleteResource, removeAllocation, saveEquipment, saveOrganizerTask, saveWorkspace } from "@/modules/resources/inventory";
import { addSupport, deleteSponsor, deleteSupport, saveSponsor } from "@/modules/resources/sponsors";
import { memberAction } from "@/server/action";

const refresh = () => revalidatePath("/", "layout");
const eventOnly = z.object({ eventId: idField });
const postOnly = z.object({ postId: idField });
const token = z.string().max(100).optional().transform((v) => v || null);
const checkbox = z.literal("on").optional().transform(Boolean);
const optionalDateTime = z.string().regex(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})?$/, "Tarih ve saat seç.").transform((v) => (v ? parseIstanbul(v) : null));
const calendarDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tarih seç.");
const optionalMoney = z.literal("").transform(() => null).or(moneyField);
const ids = z.array(z.uuid()).max(100).optional().transform((v) => v ?? []);

export const saveAnnouncementAction = memberAction(
  eventOnly.extend({ announcementId: optionalId, title: requiredText(3, 150), body: requiredText(3, 5000), roles: z.array(z.enum(eventRole.enumValues)).optional(), publishAt: optionalDateTime, sendsEmail: checkbox }),
  async ({ eventId, announcementId, roles, ...input }, actor) => {
    await saveAnnouncement(getDb(), actor, eventId, announcementId, { ...input, roles: roles ?? [] });
    refresh();
    return input.publishAt && input.publishAt > new Date() ? "Duyuru zamanı gelince yayınlanacak." : "Duyuru yayınlandı.";
  },
);
export const deleteAnnouncementAction = memberAction(eventOnly.extend({ announcementId: idField }), async ({ eventId, announcementId }, actor) => { await deleteAnnouncement(getDb(), actor, eventId, announcementId); refresh(); return "Duyuru silindi."; });

const alt = optionalText(200).optional();
const isPast = (date: Date) => date.getTime() <= Date.now() + 60_000;
const FUTURE = "Çekim zamanı gelecekte olamaz.";
/** Ek dosyada boş bırakılan çekim zamanı ilk dosyanınkidir. */
const laterTaken = optionalDateTime.refine((d) => !d || isPast(d), FUTURE).optional();
const itemFields = {
  taken1: dateTimeField.refine(isPast, FUTURE), taken2: laterTaken, taken3: laterTaken, taken4: laterTaken,
   file1Token: token, file2Token: token, file3Token: token, file4Token: token, alt1: alt, alt2: alt, alt3: alt, alt4: alt,
};
export const createPostAction = memberAction(
  eventOnly.extend({ caption: optionalText(1000), albumId: optionalId.optional(), visibility: z.enum(mediaVisibility.enumValues), userIds: ids, teamIds: ids }).extend(itemFields),
  async ({ eventId, caption, albumId, visibility, userIds, teamIds, ...files }, actor) => {
    const items = ([[files.file1Token, files.alt1, files.taken1], [files.file2Token, files.alt2, files.taken2], [files.file3Token, files.alt3, files.taken3], [files.file4Token, files.alt4, files.taken4]] as const)
      .flatMap(([fileToken, altText, takenAt]) => (fileToken ? [{ token: fileToken, altText: altText ?? null, takenAt: takenAt ?? files.taken1 }] : []));
    const post = await createPost(getDb(), actor, eventId, { caption, albumId: albumId ?? null, visibility, items, userIds, teamIds });
    refresh();
    return post.moderationStatus === "pending" ? "Paylaşımın organizatör onayına gönderildi." : "Paylaşıldı.";
  },
);
export const toggleLikeAction = memberAction(postOnly, async ({ postId }, actor) => { await toggleLike(getDb(), actor, postId); refresh(); });
export const addCommentAction = memberAction(postOnly.extend({ body: requiredText(1, 1000) }), async ({ postId, body }, actor) => { await addComment(getDb(), actor, postId, body); refresh(); return "Yorumun eklendi."; });
export const hideCommentAction = memberAction(z.object({ commentId: idField }), async ({ commentId }, actor) => { await hideComment(getDb(), actor, commentId); refresh(); return "Yorum kaldırıldı."; });
export const reportPostAction = memberAction(postOnly.extend({ reason: requiredText(3, 500) }), async ({ postId, reason }, actor) => { await reportPost(getDb(), actor, postId, reason); return "Bildirimin organizatörlere iletildi."; });
export const moderatePostAction = memberAction(postOnly.extend({ decision: z.enum(["approved", "rejected"]) }), async ({ postId, decision }, actor) => {
  await moderatePost(getDb(), actor, postId, decision);
  refresh();
  return decision === "approved" ? "Paylaşım yayında." : "Paylaşım kaldırıldı.";
});
export const deletePostAction = memberAction(postOnly, async ({ postId }, actor) => { await deletePost(getDb(), actor, postId); refresh(); return "Paylaşım silindi."; });
export const saveAlbumAction = memberAction(eventOnly.extend({ albumId: optionalId, title: requiredText(2, 100), description: optionalText(500), visibility: z.enum(mediaVisibility.enumValues) }), async ({ eventId, albumId, ...input }, actor) => {
  await saveAlbum(getDb(), actor, eventId, albumId, input);
  refresh();
  return "Albüm kaydedildi.";
});

const certificateType = z.enum(CERTIFICATE_TYPE_KEYS as [CertificateType, ...CertificateType[]]);
export const saveCertificateTemplateAction = memberAction(
  eventOnly.extend({ type: certificateType, title: requiredText(3, 80), body: requiredText(3, 400), signerName: optionalText(100), signerTitle: optionalText(100), requiresAttendance: checkbox, requiresSubmission: checkbox, autoIssue: checkbox }),
  async ({ eventId, type, title, body, signerName, signerTitle, ...conditions }, actor) => {
    await saveCertificateTemplate(getDb(), actor, eventId, type, { design: { title, body, signerName: signerName ?? "", signerTitle: signerTitle ?? "" }, conditions });
    refresh();
    return "Belge kaydedildi.";
  },
);
export const issueCertificatesAction = memberAction(eventOnly.extend({ type: certificateType }), async ({ eventId, type }, actor) => {
  const count = await issueCertificates(getDb(), actor, eventId, type);
  refresh();
  return count ? `${count} belge düzenlendi.` : "Koşulu sağlayıp belgesi olmayan kimse yok.";
});
const certificateOnly = z.object({ certificateId: idField });
export const revokeCertificateAction = memberAction(certificateOnly.extend({ reason: requiredText(3, 300) }), async ({ certificateId, reason }, actor) => { await revokeCertificate(getDb(), actor, certificateId, reason); refresh(); return "Belge iptal edildi."; });
export const replaceCertificateAction = memberAction(certificateOnly, async ({ certificateId }, actor) => { await replaceCertificate(getDb(), actor, certificateId); refresh(); return "Yeni belge düzenlendi."; });

export const saveSponsorAction = memberAction(eventOnly.extend({ sponsorId: optionalId, name: requiredText(2, 120), url: optionalUrl, category: optionalText(60), logoToken: token }), async ({ eventId, sponsorId, ...input }, actor) => {
  await saveSponsor(getDb(), actor, eventId, sponsorId, input);
  refresh();
  return "Sponsor kaydedildi.";
});
export const deleteSponsorAction = memberAction(eventOnly.extend({ sponsorId: idField }), async ({ eventId, sponsorId }, actor) => { await deleteSponsor(getDb(), actor, eventId, sponsorId); refresh(); return "Sponsor silindi."; });
export const addSupportAction = memberAction(eventOnly.extend({ sponsorId: idField, kind: z.enum(supportKind.enumValues), description: optionalText(300), value: moneyField }), async ({ eventId, ...input }, actor) => { await addSupport(getDb(), actor, eventId, input); refresh(); return "Destek kaydedildi."; });
export const deleteSupportAction = memberAction(eventOnly.extend({ supportId: idField }), async ({ eventId, supportId }, actor) => { await deleteSupport(getDb(), actor, eventId, supportId); refresh(); return "Destek silindi."; });

export const saveBudgetEntryAction = memberAction(
  eventOnly.extend({ entryId: optionalId, direction: z.enum(budgetDirection.enumValues), category: requiredText(2, 60), description: requiredText(2, 200), plannedAmount: moneyField, actualAmount: optionalMoney, entryDate: calendarDay }),
  async ({ eventId, entryId, ...input }, actor) => { await saveBudgetEntry(getDb(), actor, eventId, entryId, input); refresh(); return "Bütçe kaydı eklendi."; },
);
export const deleteBudgetEntryAction = memberAction(eventOnly.extend({ entryId: idField }), async ({ eventId, entryId }, actor) => { await deleteBudgetEntry(getDb(), actor, eventId, entryId); refresh(); return "Bütçe kaydı silindi."; });
export const saveMealAction = memberAction(eventOnly.extend({ mealDate: calendarDay, meal: z.enum(mealType.enumValues), headcount: wholeNumber(0, 10000), cost: moneyField }), async ({ eventId, ...input }, actor) => { await saveMeal(getDb(), actor, eventId, input); refresh(); return "İkram planı kaydedildi."; });
export const deleteMealAction = memberAction(eventOnly.extend({ mealId: idField }), async ({ eventId, mealId }, actor) => { await deleteMeal(getDb(), actor, eventId, mealId); refresh(); return "İkram silindi."; });

export const saveEquipmentAction = memberAction(eventOnly.extend({ equipmentId: optionalId, name: requiredText(2, 100), quantity: wholeNumber(0, 100000) }), async ({ eventId, equipmentId, ...input }, actor) => { await saveEquipment(getDb(), actor, eventId, equipmentId, input); refresh(); return "Ekipman kaydedildi."; });
export const saveWorkspaceAction = memberAction(eventOnly.extend({ name: requiredText(2, 100), capacity: z.literal("").transform(() => null).or(wholeNumber(1, 10000)) }), async ({ eventId, ...input }, actor) => { await saveWorkspace(getDb(), actor, eventId, input); refresh(); return "Alan kaydedildi."; });
export const deleteResourceAction = memberAction(eventOnly.extend({ kind: z.enum(["equipment", "workspace"]), id: idField }), async ({ eventId, kind, id }, actor) => { await deleteResource(getDb(), actor, eventId, kind, id); refresh(); return "Kayıt silindi."; });
export const allocateAction = memberAction(
  eventOnly.extend({
    teamId: idField, quantity: wholeNumber(1, 100000), startsAt: dateTimeField, endsAt: dateTimeField,
    resource: z.string().regex(/^(equipment|workspace):[0-9a-f-]{36}$/, "Kaynak seç.").transform((v) => { const [kind, id] = v.split(":"); return { kind: kind as "equipment" | "workspace", id }; }),
  }),
  async ({ eventId, ...input }, actor) => { await allocate(getDb(), actor, eventId, input); refresh(); return "Takıma ayrıldı."; },
);
export const removeAllocationAction = memberAction(eventOnly.extend({ allocationId: idField }), async ({ eventId, allocationId }, actor) => { await removeAllocation(getDb(), actor, eventId, allocationId); refresh(); return "Ayırma kaldırıldı."; });

export const saveOrganizerTaskAction = memberAction(eventOnly.extend({ taskId: optionalId, title: requiredText(2, 200), assigneeId: optionalId, dueAt: optionalDateTime, status: z.enum(taskStatus.enumValues) }), async ({ eventId, taskId, ...input }, actor) => { await saveOrganizerTask(getDb(), actor, eventId, taskId, input); refresh(); return "Görev kaydedildi."; });
export const deleteOrganizerTaskAction = memberAction(eventOnly.extend({ taskId: idField }), async ({ eventId, taskId }, actor) => { await deleteOrganizerTask(getDb(), actor, eventId, taskId); refresh(); return "Görev silindi."; });
