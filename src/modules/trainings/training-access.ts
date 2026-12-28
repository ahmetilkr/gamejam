import { and, eq } from "drizzle-orm";
import type { Database, Transaction } from "@/db/client";
import { participants, trainings, trainingSessions, trainingStaff } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { can, type Actor } from "../auth/authorization";

const forbidden = () => new AppError("FORBIDDEN", "Bu işlem için yetkin yok.");
const notFound = () => new AppError("NOT_FOUND", "Eğitim bulunamadı.");

export async function findTraining(db: Database | Transaction, trainingId: string) {
  const [training] = await db.select().from(trainings).where(eq(trainings.id, trainingId));
  if (!training) throw notFound();
  return training;
}
export async function findSession(db: Database | Transaction, sessionId: string) {
  const [session] = await db.select().from(trainingSessions).where(eq(trainingSessions.id, sessionId));
  if (!session) throw new AppError("NOT_FOUND", "Oturum bulunamadı.");
  return session;
}

/** Eğitime atanmış ve etkinlikteki rolü sürüyor mu. Rolü iptal edilen eğitmenin ataması da işlemez. */
export async function isTrainingStaff(db: Database | Transaction, actor: Actor, training: { id: string; eventId: string }) {
  if (!can(actor, "training.teach", { eventId: training.eventId })) return false;
  return (await db.$count(trainingStaff, and(eq(trainingStaff.trainingId, training.id), eq(trainingStaff.userId, actor.userId)))) > 0;
}

/** Organizatör veya eğitimin kendi ekibi. */
export async function authorizeTrainingTeam(db: Database | Transaction, actor: Actor, training: { id: string; eventId: string }) {
  if (can(actor, "training.manage", { eventId: training.eventId }) || (await isTrainingStaff(db, actor, training))) return;
  throw forbidden();
}

/** İşlemi yapan kişinin bu etkinlikteki etkin katılımcı kaydı. */
export async function findOwnParticipant(db: Database | Transaction, actor: Actor, eventId: string) {
  if (!can(actor, "event.participate", { eventId })) return null;
  const [participant] = await db.select().from(participants)
    .where(and(eq(participants.eventId, eventId), eq(participants.userId, actor.userId), eq(participants.status, "active")));
  return participant ?? null;
}
export async function requireParticipant(db: Database | Transaction, actor: Actor, eventId: string) {
  const participant = await findOwnParticipant(db, actor, eventId);
  if (!participant) throw forbidden();
  return participant;
}
