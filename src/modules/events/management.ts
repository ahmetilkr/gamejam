import { and, eq, inArray, notInArray } from "drizzle-orm";
import type { Database, Transaction } from "@/db/client";
import {
  applications, certificateTemplates, emailTemplates, eventFaqs, eventPhases, eventQuotas, events, eventSettings, eventThemes, formFields, juryCriteria, selectionCriteria,
} from "@/db/schema";
import { AppError } from "@/lib/errors";
import { slugify } from "@/lib/slug";
import { writeAudit } from "../audit/audit-log";
import { defaultFormFields } from "../applications/form-fields";
import { authorize, type Actor } from "../auth/authorization";
import { saveArchive } from "../archive/archive";
import { scheduleCertificates } from "../certificates/certificates";
import { scheduleSubmissionReminders } from "../jam/jam";
import { lockEditableEvent } from "./event-guard";

export type PhaseType = (typeof eventPhases.$inferSelect)["type"];
export type EventStatus = (typeof events.$inferSelect)["status"];
export type RequiredSettings = Pick<
  typeof eventSettings.$inferInsert, "attendanceThresholdPercent" | "lateAttendancePercent" | "invitationResponseHours"
>;

async function uniqueSlug(tx: Transaction, name: string, year: number) {
  const base = slugify(name).includes(String(year)) ? slugify(name) : `${slugify(name)}-${year}`;
  for (let i = 1; i < 100; i++) {
    const slug = i === 1 ? base : `${base}-${i}`;
    if (!(await tx.$count(events, eq(events.slug, slug)))) return slug;
  }
  throw new AppError("CONFLICT", "Bu adla çok fazla etkinlik var. Farklı bir ad dene.");
}

/** Tarihler, kişiler ve kayıtlar kopyalanmaz; yalnızca ayarlar kopyalanır. */
async function copyConfiguration(tx: Transaction, sourceId: string, eventId: string) {
  const strip = <T extends { id: string; eventId: string; createdAt: Date }>({ id: _id, createdAt: _createdAt, ...row }: T) => ({ ...row, eventId });
  // Transaction tek bağlantı kullanır; sorgular sırayla çalışır.
  const [settings] = await tx.select().from(eventSettings).where(eq(eventSettings.eventId, sourceId));
  const quotas = await tx.select().from(eventQuotas).where(eq(eventQuotas.eventId, sourceId));
  const [theme] = await tx.select().from(eventThemes).where(eq(eventThemes.eventId, sourceId));
  const faqs = await tx.select().from(eventFaqs).where(eq(eventFaqs.eventId, sourceId));
  const fields = await tx.select().from(formFields).where(eq(formFields.eventId, sourceId));
  const selection = await tx.select().from(selectionCriteria).where(eq(selectionCriteria.eventId, sourceId));
  const jury = await tx.select().from(juryCriteria).where(eq(juryCriteria.eventId, sourceId));
  const templates = await tx.select().from(emailTemplates).where(eq(emailTemplates.eventId, sourceId));
  const certificates = await tx.select().from(certificateTemplates).where(eq(certificateTemplates.eventId, sourceId));
  if (!settings) throw new AppError("CONFLICT", "Kopyalanacak etkinliğin ayarları eksik.");
  await tx.insert(eventSettings).values({ ...strip(settings), resultsAnnouncedAt: null, selectionAnnouncedAt: null, juryDueAt: null, publicVoteStartsAt: null, publicVoteEndsAt: null });
  if (quotas.length) await tx.insert(eventQuotas).values(quotas.map((q) => ({ ...strip(q), filled: 0 })));
  // Tema kopyadır: yeni etkinlikte yapılan değişiklik eskisini etkilemez (26.20).
  await tx.insert(eventThemes).values(theme ? strip(theme) : { eventId });
  if (faqs.length) await tx.insert(eventFaqs).values(faqs.map(strip));
  if (fields.length) await tx.insert(formFields).values(fields.map(strip));
  if (selection.length) await tx.insert(selectionCriteria).values(selection.map(strip));
  if (templates.length) await tx.insert(emailTemplates).values(templates.map((t) => ({ ...strip({ ...t, eventId: sourceId }), eventId })));
  if (certificates.length) await tx.insert(certificateTemplates).values(certificates.map(strip));
  if (jury.length) await tx.insert(juryCriteria).values(jury.map(strip));
}

export async function createEvent(
  db: Database, actor: Actor,
  input: { name: string; year: number; copyFromEventId: string | null; settings: RequiredSettings },
) {
  authorize(actor, "events.create");
  return db.transaction(async (tx) => {
    const { name, year, copyFromEventId } = input;
    const [source] = copyFromEventId ? await tx.select().from(events).where(eq(events.id, copyFromEventId)) : [];
    if (copyFromEventId && !source) throw new AppError("NOT_FOUND", "Kopyalanacak etkinlik bulunamadı.");
    const [event] = await tx.insert(events).values({
      name, year, slug: await uniqueSlug(tx, name, year), copiedFromEventId: source?.id,
      ...(source && {
        description: source.description, location: source.location, rules: source.rules,
        contactEmail: source.contactEmail, contactPhone: source.contactPhone, visibility: source.visibility,
      }),
    }).returning();
    if (source) {
      await copyConfiguration(tx, source.id, event.id);
    } else {
      await tx.insert(eventSettings).values({ eventId: event.id, ...input.settings });
      await tx.insert(eventThemes).values({ eventId: event.id });
      await tx.insert(formFields).values(defaultFormFields(event.id));
    }
    await writeAudit(tx, {
      actorId: actor.userId, eventId: event.id, action: "event.created", targetTable: "events", targetId: event.id,
      changes: { copiedFrom: source?.id ?? null },
    });
    return event;
  });
}

export type EventDetails = Pick<
  typeof events.$inferSelect, "name" | "year" | "description" | "location" | "contactEmail" | "contactPhone" | "rules" | "visibility"
>;

export async function updateEventDetails(db: Database, actor: Actor, eventId: string, input: EventDetails) {
  authorize(actor, "event.manage", { eventId });
  await db.transaction(async (tx) => {
    const before = await lockEditableEvent(tx, eventId);
    const fields = (Object.keys(input) as (keyof EventDetails)[]).filter((key) => before[key] !== input[key]);
    if (!fields.length) return;
    await tx.update(events).set(input).where(eq(events.id, eventId));
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "event.updated", targetTable: "events", targetId: eventId, changes: { fields } });
  });
}

const PHASE_ORDER: PhaseType[] = ["application", "training", "jam", "results"];

export async function updateEventPhases(
  db: Database, actor: Actor, eventId: string, phases: { type: PhaseType; startsAt: Date; endsAt: Date }[],
) {
  authorize(actor, "event.manage", { eventId });
  const ordered = PHASE_ORDER.flatMap((type) => phases.find((p) => p.type === type) ?? []);
  ordered.forEach((phase, i) => {
    if (phase.endsAt <= phase.startsAt) throw new AppError("INVALID_INPUT", "Her aşamanın bitişi başlangıcından sonra olmalı.");
    if (i > 0 && phase.startsAt < ordered[i - 1].startsAt) {
      throw new AppError("INVALID_INPUT", "Aşamalar başvuru, eğitim, yarışma, sonuç sırasıyla başlamalı.");
    }
  });
  await db.transaction(async (tx) => {
    const event = await lockEditableEvent(tx, eventId);
    if (event.status === "published" && !ordered.some((p) => p.type === "application")) {
      throw new AppError("INVALID_INPUT", "Yayındaki etkinlikte başvuru tarihleri boş bırakılamaz.");
    }
    const types = ordered.map((p) => p.type);
    await tx.delete(eventPhases).where(and(eq(eventPhases.eventId, eventId), types.length ? notInArray(eventPhases.type, types) : undefined));
    for (const phase of ordered) {
      await tx.insert(eventPhases).values({ eventId, ...phase })
        .onConflictDoUpdate({ target: [eventPhases.eventId, eventPhases.type], set: { startsAt: phase.startsAt, endsAt: phase.endsAt } });
    }
    const jam = ordered.find((p) => p.type === "jam");
    if (jam) await scheduleSubmissionReminders(tx, eventId, jam.endsAt);
    await scheduleCertificates(tx, eventId);
    await writeAudit(tx, {
      actorId: actor.userId, eventId, action: "event.phases_updated", targetTable: "event_phases",
      changes: Object.fromEntries(ordered.map((p) => [p.type, [p.startsAt.toISOString(), p.endsAt.toISOString()]])),
    });
  });
}

const TRANSITIONS: Record<EventStatus, EventStatus[]> = { draft: ["published"], published: ["draft", "archived"], archived: ["published"] };

export async function setEventStatus(db: Database, actor: Actor, eventId: string, status: EventStatus) {
  authorize(actor, "event.manage", { eventId });
  await db.transaction(async (tx) => {
    const [event] = await tx.select().from(events).where(eq(events.id, eventId)).for("update");
    if (!event) throw new AppError("NOT_FOUND", "Etkinlik bulunamadı.");
    if (!TRANSITIONS[event.status].includes(status)) throw new AppError("CONFLICT", "Etkinlik bu duruma geçirilemez.");
    if (event.status === "archived") authorize(actor, "events.create"); // arşivden çıkarma yalnızca sistem yöneticisinde
    if (event.status === "draft") {
      const hasDates = await tx.$count(eventPhases, and(eq(eventPhases.eventId, eventId), inArray(eventPhases.type, ["application"])));
      if (!hasDates) throw new AppError("CONFLICT", "Yayınlamadan önce başvuru tarihlerini gir.");
    }
    if (status === "draft" && (await tx.$count(applications, eq(applications.eventId, eventId)))) {
      throw new AppError("CONFLICT", "Başvuru alınmış etkinlik taslağa döndürülemez.");
    }
    await tx.update(events).set({ status }).where(eq(events.id, eventId));
    if (status === "archived") await saveArchive(tx, eventId);
    await writeAudit(tx, {
      actorId: actor.userId, eventId, action: "event.status_changed", targetTable: "events", targetId: eventId,
      changes: { from: event.status, to: status },
    });
  });
}
