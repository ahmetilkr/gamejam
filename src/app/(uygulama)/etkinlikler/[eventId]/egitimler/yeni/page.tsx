import type { Metadata } from "next";
import { getDb } from "@/db/client";
import { can } from "@/modules/auth/authorization";
import { listAssignableStaff } from "@/modules/trainings/program";
import { requireEventActor } from "@/server/event-page";
import { TrainingForm } from "../training-form";

export const metadata: Metadata = { title: "Yeni eğitim" };

export default async function NewTrainingPage({ params }: PageProps<"/etkinlikler/[eventId]/egitimler/yeni">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "training.manage", { eventId: id }));
  const people = await listAssignableStaff(getDb(), actor, eventId);
  return <div className="max-w-2xl"><h2 className="mb-5 text-2xl font-bold">Yeni eğitim</h2><TrainingForm eventId={eventId} people={people} /></div>;
}
