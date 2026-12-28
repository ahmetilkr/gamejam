import type { Metadata } from "next";
import { ActionForm, ConfirmButton, Field, SubmitButton } from "@/components/form";
import { PageHeader } from "@/components/page-header";
import { getDb } from "@/db/client";
import { can } from "@/modules/auth/authorization";
import { listFaculties } from "@/modules/applications/departments";
import { requireActorWho } from "@/server/request";
import { addDepartmentAction, removeDepartmentAction } from "./actions";

export const metadata: Metadata = { title: "Fakülte ve bölümler" };

export default async function DepartmentsPage() {
  await requireActorWho((a) => can(a, "events.create"));
  const faculties = await listFaculties(getDb());
  return (
    <div className="max-w-2xl">
      <PageHeader title="Fakülte ve bölümler">Başvuru formundaki liste. Bütün etkinliklerde ortaktır.</PageHeader>
      <div className="panel mb-8">
        <ActionForm action={addDepartmentAction} clearOnSuccess>
          <Field label="Fakülte veya yüksekokul" name="faculty" list="fakulteler" required minLength={2} maxLength={150} />
          <datalist id="fakulteler">{faculties.map((f) => <option key={f.id} value={f.name} />)}</datalist>
          <Field label="Bölüm" name="department" required minLength={2} maxLength={150} />
          <SubmitButton>Bölüm ekle</SubmitButton>
        </ActionForm>
      </div>
      {faculties.length === 0 && <p className="panel">Liste boş. Aday başvurabilsin diye en az bir bölüm ekle.</p>}
      {faculties.map((f) => (
        <section key={f.id} className="mb-6">
          <h2 className="text-lg font-semibold">{f.name}</h2>
          <ul className="rows">
            {f.departments.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-2">
                {d.name}
                <ActionForm action={removeDepartmentAction} className="flex flex-wrap gap-2">
                  <input type="hidden" name="departmentId" value={d.id} />
                  <ConfirmButton question="Listeden çıkarılsın mı?" label={`${d.name} bölümünü çıkar`}>Çıkar</ConfirmButton>
                </ActionForm>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
