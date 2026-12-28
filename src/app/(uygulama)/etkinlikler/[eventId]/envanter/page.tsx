import type { Metadata } from "next";
import { ActionForm, ConfirmButton, Field, SelectField, SubmitButton } from "@/components/form";
import { getDb } from "@/db/client";
import { formatDateTime } from "@/lib/labels";
import { can } from "@/modules/auth/authorization";
import { getInventory } from "@/modules/resources/inventory";
import { requireEventActor } from "@/server/event-page";
import { allocateAction, deleteResourceAction, removeAllocationAction, saveEquipmentAction, saveWorkspaceAction } from "../support-actions";

export const metadata: Metadata = { title: "Ekipman ve alan" };

export default async function InventoryPage({ params }: PageProps<"/etkinlikler/[eventId]/envanter">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "event.manage", { eventId: id }));
  const { equipment, workspaces, allocations, teams } = await getInventory(getDb(), actor, eventId);
  const event = <input type="hidden" name="eventId" value={eventId} />;
  const remove = (kind: string, id: string, name: string) => <ActionForm action={deleteResourceAction}>{event}<input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={id} /><ConfirmButton question="Silinsin mi?" label={`${name} kaydını sil`}>Sil</ConfirmButton></ActionForm>;
  return (
    <div className="grid gap-12">
      <div className="grid gap-10 md:grid-cols-2">
        <section aria-labelledby="ekipman" className="grid content-start gap-4">
          <h2 id="ekipman" className="text-xl font-semibold">Ekipman</h2>
          {equipment.length === 0 && <p className="text-muted">Henüz ekipman yok.</p>}
          <ul className="rows">
            {equipment.map((e) => (
              <li key={e.id} className="flex flex-wrap items-start justify-between gap-3">
                <span className="py-2">{e.name}, <strong>{e.quantity} adet</strong></span>
                <div className="flex flex-wrap items-start gap-3">
                  <details><summary className="min-h-11 cursor-pointer py-2" aria-label={`${e.name} kaydını düzenle`}>Düzenle</summary>
                    <ActionForm action={saveEquipmentAction}>{event}<input type="hidden" name="equipmentId" value={e.id} /><Field label="Ad" name="name" defaultValue={e.name} required maxLength={100} /><Field label="Adet" name="quantity" type="number" min={0} defaultValue={e.quantity} required /><SubmitButton>Kaydet</SubmitButton></ActionForm></details>
                  {remove("equipment", e.id, e.name)}
                </div>
              </li>
            ))}
          </ul>
          <div className="panel"><ActionForm action={saveEquipmentAction} clearOnSuccess>{event}<input type="hidden" name="equipmentId" value="" /><Field label="Ekipmanın adı" name="name" required maxLength={100} placeholder="Dizüstü bilgisayar" /><Field label="Adet" name="quantity" type="number" min={0} required /><SubmitButton>Ekipman ekle</SubmitButton></ActionForm></div>
        </section>
        <section aria-labelledby="alan" className="grid content-start gap-4">
          <h2 id="alan" className="text-xl font-semibold">Çalışma alanları</h2>
          {workspaces.length === 0 && <p className="text-muted">Henüz alan yok.</p>}
          <ul className="rows">{workspaces.map((w) => <li key={w.id} className="flex flex-wrap items-start justify-between gap-3"><span className="py-2">{w.name}, {w.capacity ? `${w.capacity} kişilik` : "tek takımlık"}</span>{remove("workspace", w.id, w.name)}</li>)}</ul>
          <div className="panel"><ActionForm action={saveWorkspaceAction} clearOnSuccess>{event}<Field label="Alanın adı" name="name" required maxLength={100} placeholder="Laboratuvar 1" /><Field label="Kaç kişilik" name="capacity" type="number" min={1} hint="Boş bırakırsan aynı anda tek takım kullanır." /><SubmitButton>Alan ekle</SubmitButton></ActionForm></div>
        </section>
      </div>
      <section aria-labelledby="ayirma" className="grid gap-4">
        <h2 id="ayirma" className="text-xl font-semibold">Takımlara ayrılanlar</h2>
        {allocations.length === 0 && <p className="text-muted">Henüz ayrılan kaynak yok.</p>}
        <ul className="rows">
          {allocations.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-3">
              <span><strong>{a.team}</strong>: {a.workspace ?? `${a.quantity} × ${a.equipment}`}<span className="text-muted">, {formatDateTime(a.startsAt)} – {formatDateTime(a.endsAt)}</span></span>
              <ActionForm action={removeAllocationAction}>{event}<input type="hidden" name="allocationId" value={a.id} /><ConfirmButton question="Ayırma kaldırılsın mı?" label={`${a.team} için ${a.workspace ?? a.equipment} ayırmasını kaldır`}>Kaldır</ConfirmButton></ActionForm>
            </li>
          ))}
        </ul>
        {teams.length === 0 || equipment.length + workspaces.length === 0 ? <p className="text-muted">Ayırmak için önce takımları kur ve bir kaynak ekle.</p> : (
          <div className="panel max-w-xl">
            <h3 className="mb-4 font-semibold">Takıma ayır</h3>
            <ActionForm action={allocateAction}>
              {event}
              <SelectField label="Takım" name="teamId" required options={teams.map((t) => ({ value: t.id, label: t.name }))} />
              <SelectField label="Kaynak" name="resource" required options={[...equipment.map((e) => ({ value: `equipment:${e.id}`, label: e.name, group: "Ekipman" })), ...workspaces.map((w) => ({ value: `workspace:${w.id}`, label: w.name, group: "Çalışma alanı" }))]} />
              <Field label="Adet" name="quantity" type="number" min={1} defaultValue={1} required hint="Çalışma alanında dikkate alınmaz." />
              <Field label="Başlangıç" name="startsAt" type="datetime-local" required />
              <Field label="Bitiş" name="endsAt" type="datetime-local" required />
              <SubmitButton>Ayır</SubmitButton>
            </ActionForm>
          </div>
        )}
      </section>
    </div>
  );
}
