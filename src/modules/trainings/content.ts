import { and, asc, desc, eq, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { files, participants, trainingAnswers, trainingFeedback, trainingMaterials, trainingQuestions, trainingSessions, users } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { writeAudit } from "../audit/audit-log";
import { authorize, can, type Actor } from "../auth/authorization";
import { lockEditableEvent } from "../events/event-guard";
import { claimUpload, releaseFile } from "../files/uploads";
import { notifyUsers } from "../notifications/notify";
import { authorizeTrainingTeam, findOwnParticipant, findTraining, isTrainingStaff, requireParticipant } from "./training-access";

export type MaterialType = (typeof trainingMaterials.$inferSelect)["type"];
type MaterialInput = { type: MaterialType; title: string; body: string | null; url: string | null; fileToken: string | null };

/** Materyal, soru ve değerlendirmeler; yalnızca etkinlikte rolü olanlar görür (06.7). */
export async function getTrainingContent(db: Database, actor: Actor, trainingId: string) {
  const training = await findTraining(db, trainingId);
  const { eventId } = training;
  authorize(actor, "event.view", { eventId });
  const isTeam = can(actor, "training.manage", { eventId }) || (await isTrainingStaff(db, actor, training));
  const [materials, questions, answers, participant, [rating]] = await Promise.all([
    db.select({ material: trainingMaterials, fileName: files.originalName, sizeBytes: files.sizeBytes }).from(trainingMaterials)
      .leftJoin(files, eq(files.id, trainingMaterials.fileId)).where(eq(trainingMaterials.trainingId, trainingId)).orderBy(asc(trainingMaterials.createdAt)),
    db.select({ id: trainingQuestions.id, body: trainingQuestions.body, createdAt: trainingQuestions.createdAt, author: users.fullName }).from(trainingQuestions)
      .innerJoin(participants, eq(participants.id, trainingQuestions.participantId)).innerJoin(users, eq(users.id, participants.userId))
      .where(eq(trainingQuestions.trainingId, trainingId)).orderBy(desc(trainingQuestions.createdAt)).limit(200),
    db.select({ id: trainingAnswers.id, questionId: trainingAnswers.questionId, body: trainingAnswers.body, createdAt: trainingAnswers.createdAt, author: users.fullName }).from(trainingAnswers)
      .innerJoin(trainingQuestions, eq(trainingQuestions.id, trainingAnswers.questionId)).innerJoin(users, eq(users.id, trainingAnswers.authorId))
      .where(eq(trainingQuestions.trainingId, trainingId)).orderBy(asc(trainingAnswers.createdAt)),
    findOwnParticipant(db, actor, eventId),
    db.select({ count: sql<number>`count(*)::int`, average: sql<number | null>`round(avg(${trainingFeedback.rating}), 1)::float` }).from(trainingFeedback).where(eq(trainingFeedback.trainingId, trainingId)),
  ]);
  const [own] = participant
    ? await db.select().from(trainingFeedback).where(and(eq(trainingFeedback.trainingId, trainingId), eq(trainingFeedback.participantId, participant.id))) : [];
  // Yorumlar ekibe adsız gösterilir; katılımcı yalnızca kendi değerlendirmesini görür.
  const comments = isTeam
    ? await db.select({ rating: trainingFeedback.rating, comment: trainingFeedback.comment }).from(trainingFeedback).where(eq(trainingFeedback.trainingId, trainingId)).orderBy(asc(trainingFeedback.id)) : [];
  return {
    isTeam, isParticipant: Boolean(participant), materials, ownFeedback: own ?? null, rating: isTeam ? rating : null, comments,
    questions: questions.map((q) => ({ ...q, answers: answers.filter((a) => a.questionId === q.id) })),
  };
}

export async function addMaterial(db: Database, actor: Actor, trainingId: string, input: MaterialInput) {
  const training = await findTraining(db, trainingId);
  const { eventId } = training;
  await authorizeTrainingTeam(db, actor, training);
  if ([input.body, input.url, input.fileToken].filter(Boolean).length !== 1) throw new AppError("INVALID_INPUT", "Dosya, bağlantı veya nottan yalnızca birini ekle.");
  return db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const fileId = input.fileToken ? (await claimUpload(tx, actor, { token: input.fileToken, purpose: "training_material", eventId })).id : null;
    const [material] = await tx.insert(trainingMaterials).values({ trainingId, type: input.type, title: input.title, body: input.body, url: input.url, fileId }).returning();
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "material.added", targetTable: "training_materials", targetId: material.id, changes: { type: input.type } });
    return material;
  });
}

export async function removeMaterial(db: Database, actor: Actor, materialId: string) {
  const [material] = await db.select().from(trainingMaterials).where(eq(trainingMaterials.id, materialId));
  if (!material) throw new AppError("NOT_FOUND", "Materyal bulunamadı.");
  const training = await findTraining(db, material.trainingId);
  await authorizeTrainingTeam(db, actor, training);
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, training.eventId);
    await tx.delete(trainingMaterials).where(eq(trainingMaterials.id, materialId));
    // Dosya hemen silinmez; süresi dolmuş yükleme gibi işaretlenir ve çalışan süreç siler.
    if (material.fileId) await releaseFile(tx, material.fileId);
    await writeAudit(tx, { actorId: actor.userId, eventId: training.eventId, action: "material.removed", targetTable: "training_materials", targetId: materialId });
  });
}

export async function askQuestion(db: Database, actor: Actor, trainingId: string, body: string) {
  const training = await findTraining(db, trainingId);
  const participant = await requireParticipant(db, actor, training.eventId);
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, training.eventId);
    const [question] = await tx.insert(trainingQuestions).values({ trainingId, participantId: participant.id, body }).returning({ id: trainingQuestions.id });
    const staff = await tx.execute<{ user_id: string }>(sql`select user_id from training_staff where training_id = ${trainingId}`);
    await notifyUsers(tx, staff.rows.map((r) => r.user_id), {
      type: "question", eventId: training.eventId, title: `Yeni soru: ${training.title}`, body: body.slice(0, 200), href: `/etkinlikler/${training.eventId}/egitimler/${trainingId}`, key: `question:${question.id}`,
    });
  });
}

export async function answerQuestion(db: Database, actor: Actor, questionId: string, body: string) {
  const [question] = await db.select({ trainingId: trainingQuestions.trainingId, askerId: participants.userId }).from(trainingQuestions)
    .innerJoin(participants, eq(participants.id, trainingQuestions.participantId)).where(eq(trainingQuestions.id, questionId));
  if (!question) throw new AppError("NOT_FOUND", "Soru bulunamadı.");
  const training = await findTraining(db, question.trainingId);
  await authorizeTrainingTeam(db, actor, training);
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, training.eventId);
    const [answer] = await tx.insert(trainingAnswers).values({ questionId, authorId: actor.userId, body }).returning({ id: trainingAnswers.id });
    await notifyUsers(tx, [question.askerId], {
      type: "answer", eventId: training.eventId, title: `Soruna cevap geldi: ${training.title}`, body: body.slice(0, 200), href: `/etkinlikler/${training.eventId}/egitimler/${training.id}`, key: `answer:${answer.id}`,
    });
  });
}

/** Değerlendirme ilk oturum başladıktan sonra verilir; yeniden verilirse eskisinin yerine geçer. */
export async function saveFeedback(db: Database, actor: Actor, trainingId: string, input: { rating: number; comment: string | null }) {
  const training = await findTraining(db, trainingId);
  const participant = await requireParticipant(db, actor, training.eventId);
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, training.eventId);
    const started = await tx.$count(trainingSessions, and(eq(trainingSessions.trainingId, trainingId), sql`${trainingSessions.startsAt} <= now() and ${trainingSessions.cancelledAt} is null`));
    if (!started) throw new AppError("CLOSED", "Eğitim başlamadan değerlendirilemez.");
    await tx.insert(trainingFeedback).values({ trainingId, participantId: participant.id, ...input })
      .onConflictDoUpdate({ target: [trainingFeedback.trainingId, trainingFeedback.participantId], set: input });
  });
}
