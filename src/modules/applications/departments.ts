import { asc, eq } from "drizzle-orm";
import type { Database } from "@/db/client";
import { applications, departments, faculties } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { writeAudit } from "../audit/audit-log";
import { authorize, type Actor } from "../auth/authorization";

/** Başvuru formundaki fakülte ve bölüm listesi; bütün etkinliklerde ortaktır. */
export async function listFaculties(db: Database) {
  const rows = await db.select({ facultyId: faculties.id, faculty: faculties.name, id: departments.id, name: departments.name })
    .from(faculties).leftJoin(departments, eq(departments.facultyId, faculties.id)).orderBy(asc(faculties.name), asc(departments.name));
  const byFaculty = new Map<string, { id: string; name: string; departments: { id: string; name: string }[] }>();
  for (const row of rows) {
    const faculty = byFaculty.get(row.facultyId) ?? { id: row.facultyId, name: row.faculty, departments: [] };
    if (row.id && row.name) faculty.departments.push({ id: row.id, name: row.name });
    byFaculty.set(row.facultyId, faculty);
  }
  return [...byFaculty.values()];
}

export async function addDepartment(db: Database, actor: Actor, input: { faculty: string; department: string }) {
  authorize(actor, "events.create");
  await db.transaction(async (tx) => {
    await tx.insert(faculties).values({ name: input.faculty }).onConflictDoNothing();
    const [faculty] = await tx.select().from(faculties).where(eq(faculties.name, input.faculty));
    const [added] = await tx.insert(departments).values({ facultyId: faculty.id, name: input.department }).onConflictDoNothing().returning();
    if (!added) throw new AppError("CONFLICT", "Bu bölüm zaten listede.");
    await writeAudit(tx, { actorId: actor.userId, action: "department.added", targetTable: "departments", targetId: added.id });
  });
}

export async function removeDepartment(db: Database, actor: Actor, departmentId: string) {
  authorize(actor, "events.create");
  await db.transaction(async (tx) => {
    if (await tx.$count(applications, eq(applications.departmentId, departmentId))) {
      throw new AppError("CONFLICT", "Bu bölümden başvuru var, listeden çıkarılamaz.");
    }
    const [removed] = await tx.delete(departments).where(eq(departments.id, departmentId)).returning();
    if (!removed) throw new AppError("NOT_FOUND", "Bölüm bulunamadı.");
    if (!(await tx.$count(departments, eq(departments.facultyId, removed.facultyId)))) await tx.delete(faculties).where(eq(faculties.id, removed.facultyId));
    await writeAudit(tx, { actorId: actor.userId, action: "department.removed", targetTable: "departments", targetId: departmentId });
  });
}
