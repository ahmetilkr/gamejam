"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { idField } from "@/lib/form-schemas";
import { addDepartment, removeDepartment } from "@/modules/applications/departments";
import { memberAction } from "@/server/action";

const name = z.string().trim().min(2, "En az 2 karakter yaz.").max(150, "En fazla 150 karakter yaz.");
export const addDepartmentAction = memberAction(z.object({ faculty: name, department: name }), async (input, actor) => {
  await addDepartment(getDb(), actor, input);
  revalidatePath("/yonetim/bolumler");
  return `${input.department} eklendi.`;
});
export const removeDepartmentAction = memberAction(z.object({ departmentId: idField }), async ({ departmentId }, actor) => {
  await removeDepartment(getDb(), actor, departmentId);
  revalidatePath("/yonetim/bolumler");
  return "Bölüm listeden çıkarıldı.";
});
