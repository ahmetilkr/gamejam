import type { Metadata } from "next";
import { ActionForm, ConfirmButton, Field, SelectField, SubmitButton } from "@/components/form";
import { getDb } from "@/db/client";
import { toInputValue } from "@/lib/istanbul-time";
import { formatDateTime, TASK_STATUS_LABELS, toOptions } from "@/lib/labels";
import { can } from "@/modules/auth/authorization";
import { listOrganizerTasks } from "@/modules/resources/inventory";
import { requireEventActor } from "@/server/event-page";
import { deleteOrganizerTaskAction, saveOrganizerTaskAction } from "../support-actions";

export const metadata: Metadata = { title: "Görevler" };
type Data = Awaited<ReturnType<typeof listOrganizerTasks>>;

function TaskForm({ eventId, task, organizers }: { eventId: string; task?: Data["tasks"][number]; organizers: Data["organizers"] }) {
  return (
    <ActionForm action={saveOrganizerTaskAction} clearOnSuccess={!task}>
      <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="taskId" value={task?.id ?? ""} />
      <Field label="Görev" name="title" defaultValue={task?.title} required minLength={2} maxLength={200} />
      <SelectField label="Sorumlu" name="assigneeId" placeholder="Henüz kimse" defaultValue={task?.assigneeId ?? ""} options={organizers.map((o) => ({ value: o.id, label: o.fullName }))} />
      <Field label="Son tarih" name="dueAt" type="datetime-local" defaultValue={toInputValue(task?.dueAt)} />
      <SelectField label="Durum" name="status" placeholder={null} defaultValue={task?.status ?? "todo"} options={toOptions(TASK_STATUS_LABELS)} />
      <SubmitButton>{task ? "Kaydet" : "Görev ekle"}</SubmitButton>
    </ActionForm>
  );
}

export default async function TasksPage({ params }: PageProps<"/etkinlikler/[eventId]/gorevler">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "event.manage", { eventId: id }));
  const { tasks, organizers } = await listOrganizerTasks(getDb(), actor, eventId);
  const now = new Date();
  return (
    <div className="grid max-w-3xl gap-8">
      {tasks.length === 0 ? <p className="panel">Henüz görev yok.</p> : (
        <ul className="rows">
          {tasks.map((t) => (
            <li key={t.id}>
              <p className={t.status === "done" ? "text-muted line-through" : "text-lg font-medium"}>{t.title}</p>
              <p className="text-muted">{TASK_STATUS_LABELS[t.status]}, {t.assignee ?? "sorumlusu yok"}{t.dueAt && <span className={t.status !== "done" && t.dueAt < now ? "font-medium text-danger" : ""}>, son tarih {formatDateTime(t.dueAt)}{t.status !== "done" && t.dueAt < now && " (geçti)"}</span>}</p>
              <details>
                <summary className="link min-h-11 cursor-pointer py-2" aria-label={`${t.title} görevini düzenle`}>Düzenle</summary>
                <div className="panel grid gap-4"><TaskForm eventId={eventId} task={t} organizers={organizers} />
                  <ActionForm action={deleteOrganizerTaskAction}><input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="taskId" value={t.id} /><ConfirmButton question="Görev silinsin mi?">Sil</ConfirmButton></ActionForm></div>
              </details>
            </li>
          ))}
        </ul>
      )}
      <section className="panel" aria-labelledby="yeni"><h2 id="yeni" className="mb-4 text-xl font-semibold">Yeni görev</h2><TaskForm eventId={eventId} organizers={organizers} /></section>
    </div>
  );
}
