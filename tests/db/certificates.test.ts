import { eq } from "drizzle-orm";
import { afterAll, describe, expect, test } from "vitest";
import * as s from "@/db/schema";
import { renderCertificate } from "@/modules/certificates/certificate-pdf";
import { CERTIFICATE_TYPES, findDownloadable, getCertificateManagement, issueAutomatically, issueCertificates, listOwnCertificates, replaceCertificate, revokeCertificate, saveCertificateTemplate, verifyCertificate, type CertificateType } from "@/modules/certificates/certificates";
import { updateEventPhases } from "@/modules/events/management";
import { adminActor, APP_URL, hours, temporaryStorage } from "../setup/application-fixtures";
import { roleActor } from "../setup/auth-fixtures";
import { camp, notificationsOf, participantActor, sessionAt } from "../setup/camp-fixtures";
import { jam, submittedGame } from "../setup/jam-fixtures";
import { openTestDatabase } from "../setup/test-database";

const { db, close } = openTestDatabase();
const disk = temporaryStorage();
afterAll(async () => { disk.remove(); await close(); });
const design = (type: CertificateType) => ({ ...CERTIFICATE_TYPES[type].design, signerName: "Doç. Dr. Işıl Şöğüt", signerTitle: "Bölüm Başkanı" });

/** Bir kişi gelmiş, bir kişi gelmemiş, eğitimi bitmiş etkinlik. */
async function attended() {
  const admin = await adminActor(db);
  const c = await camp(db, admin);
  const [came, missed] = [await participantActor(db, c.event.id), await participantActor(db, c.event.id)];
  const session = await sessionAt(db, c.training, -5);
  await db.insert(s.attendanceRecords).values([came, missed].map((p, i) => ({ eventId: c.event.id, sessionId: session.id, participantId: p.participant.id, status: i ? "absent" as const : "present" as const, method: "manual" as const })));
  const template = (type: CertificateType, conditions = {}) => saveCertificateTemplate(db, admin, c.event.id, type, { design: design(type), conditions });
  const issue = (type: CertificateType) => issueCertificates(db, admin, c.event.id, type);
  return { ...c, admin, came, missed, template, issue };
}

describe("belgeler", () => {
  test("koşulu sağlayana bir kez düzenlenir; eğitmen ve yardımcısı ayrı belge alır", async () => {
    const { event, came, missed, instructor, assistant, template, issue } = await attended();
    await expect(issue("participation")).rejects.toMatchObject({ code: "CONFLICT" });
    await template("participation");
    await template("training_completion");
    await template("instructor");
    await template("assistant_instructor");
    expect(await issue("training_completion")).toBe(1);
    expect(await issue("participation")).toBe(2);
    expect(await issue("participation")).toBe(0);
    expect(await issue("instructor")).toBe(1);
    expect(await issue("assistant_instructor")).toBe(1);
    expect((await listOwnCertificates(db, missed.actor)).map((c) => c.type)).toEqual(["participation"]);
    expect((await listOwnCertificates(db, came.actor)).map((c) => c.type).sort()).toEqual(["participation", "training_completion"]);
    expect((await listOwnCertificates(db, instructor))[0].content.body).toContain(event.name);
    expect((await listOwnCertificates(db, assistant)).map((c) => c.type)).toEqual(["assistant_instructor"]);
    expect((await notificationsOf(db, came.actor.userId)).filter((n) => n.type === "certificate")).toHaveLength(2);
  });

  test("devam koşulu eklenen katılım belgesi gelmeyene verilmez", async () => {
    const { template, issue } = await attended();
    await template("participation", { requiresAttendance: true });
    expect(await issue("participation")).toBe(1);
  });

  test("otomatik düzenleme etkinlik bitince çalışır, iptal edileni yeniden vermez", async () => {
    const { event, admin, came, template } = await attended();
    await template("participation", { autoIssue: true });
    await template("training_completion");
    await issueAutomatically(db, event.id);
    expect(await db.$count(s.certificates, eq(s.certificates.eventId, event.id))).toBe(0); // başvuru aşaması sürüyor
    await updateEventPhases(db, admin, event.id, [{ type: "application", startsAt: hours(-50), endsAt: hours(-1) }]);
    expect((await db.select().from(s.jobs).where(eq(s.jobs.type, "certificates.issue"))).some((j) => (j.payload as { eventId: string }).eventId === event.id)).toBe(true);
    await issueAutomatically(db, event.id);
    expect(await db.$count(s.certificates, eq(s.certificates.eventId, event.id))).toBe(2); // otomatik seçilmeyen tür verilmez
    const [own] = await listOwnCertificates(db, came.actor);
    await revokeCertificate(db, admin, own.id, "Yanlış ad");
    await issueAutomatically(db, event.id);
    expect(await listOwnCertificates(db, came.actor)).toHaveLength(1);
  });

  test("26.22 iptal edilen belge doğrulamada geçersiz görünür, indirilemez ve yenisi düzenlenebilir", async () => {
    const { event, admin, came, missed, template, issue } = await attended();
    await template("participation");
    await issue("participation");
    const [own] = await listOwnCertificates(db, came.actor);
    for (const code of [own.verificationCode, own.certificateNo, ` ${own.certificateNo.toLowerCase()} `]) expect(await verifyCertificate(db, code)).toMatchObject({ isValid: true, eventName: event.name });
    expect(JSON.stringify(await verifyCertificate(db, own.certificateNo))).not.toContain(came.actor.email);
    expect(await findDownloadable(db, missed.actor, own.id)).toBeNull();
    expect(await findDownloadable(db, came.actor, own.id)).not.toBeNull();
    await expect(revokeCertificate(db, came.actor, own.id, "x")).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(replaceCertificate(db, admin, own.id)).rejects.toMatchObject({ code: "CONFLICT" });

    await revokeCertificate(db, admin, own.id, "Ad yanlış yazılmış");
    expect(await verifyCertificate(db, own.verificationCode)).toMatchObject({ isValid: false });
    expect(await findDownloadable(db, came.actor, own.id)).toBeNull();
    expect(await findDownloadable(db, admin, own.id)).toBeNull();
    await db.update(s.users).set({ fullName: "Düzeltilmiş İsim" }).where(eq(s.users.id, came.actor.userId));
    await replaceCertificate(db, admin, own.id);
    await expect(replaceCertificate(db, admin, own.id)).rejects.toMatchObject({ code: "CONFLICT" });
    const fresh = (await listOwnCertificates(db, came.actor)).find((c) => !c.revokedAt)!;
    expect(fresh.content.fullName).toBe("Düzeltilmiş İsim");
    expect(fresh.certificateNo).not.toBe(own.certificateNo);
    expect(await verifyCertificate(db, own.verificationCode)).toMatchObject({ isValid: false });
    expect(await verifyCertificate(db, "GJ2027-YOKYOKYO")).toBeNull();
  });

  test("ödül belgesi sonuç açıklanınca takımın bütün üyelerine, jüri belgesi değerlendirme gönderene verilir", async () => {
    const admin = await adminActor(db);
    const { event, teams } = await jam(db, admin);
    const second = await participantActor(db, event.id);
    await db.insert(s.teamMembers).values({ eventId: event.id, teamId: teams[0].team.id, participantId: second.participant.id });
    const game = await submittedGame(db, teams[0].actor, teams[0].team.id);
    const [category] = await db.insert(s.awardCategories).values({ eventId: event.id, name: "En iyi oyun" }).returning();
    await db.insert(s.awards).values({ eventId: event.id, categoryId: category.id, gameId: game.id, rank: 1 });
    const [juror, idle] = [await roleActor(db, event.id, "jury"), await roleActor(db, event.id, "jury")];
    await db.insert(s.juryEvaluations).values({ eventId: event.id, gameId: game.id, jurorId: juror.userId, status: "submitted", submittedAt: new Date() });
    for (const type of ["award", "jury"] as const) await saveCertificateTemplate(db, admin, event.id, type, { design: design(type), conditions: { autoIssue: true } });
    expect(await issueCertificates(db, admin, event.id, "award")).toBe(0);
    expect(await issueCertificates(db, admin, event.id, "jury")).toBe(1);
    expect(await listOwnCertificates(db, idle)).toEqual([]);
    await db.update(s.eventSettings).set({ resultsAnnouncedAt: hours(-1) }).where(eq(s.eventSettings.eventId, event.id));
    await issueAutomatically(db, event.id);
    for (const actor of [teams[0].actor, second.actor]) expect((await listOwnCertificates(db, actor))[0].content.body).toContain("En iyi oyun");
    expect(await listOwnCertificates(db, teams[1].actor)).toEqual([]);
  });

  test("PDF Türkçe harflerle üretilir; yönetim yalnızca etkinliği yönetene açıktır", async () => {
    const { event, admin, came, instructor, template, issue } = await attended();
    await template("participation");
    await issue("participation");
    const [own] = await listOwnCertificates(db, came.actor);
    const pdf = await renderCertificate(db, disk.storage, { ...own, content: { ...own.content, fullName: "Ğülşah İğdır Çöğüş" } }, APP_URL);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.includes("DejaVuSerif-Bold")).toBe(true);
    for (const actor of [came.actor, instructor]) await expect(getCertificateManagement(db, actor, event.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(issueCertificates(db, instructor, event.id, "instructor")).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
