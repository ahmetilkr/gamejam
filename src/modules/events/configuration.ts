import { and, asc, eq, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { eventFaqs, eventPhases, eventQuotas, events, eventSettings, eventThemes, type HomeLayout, type ThemeColors } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { writeAudit } from "../audit/audit-log";
import { authorize, type Actor } from "../auth/authorization";
import { claimUpload } from "../files/uploads";
import { lockEditableEvent } from "./event-guard";
import { contrastProblems } from "./theme-options";

/** Yönetim ekranlarının okuduğu bütün yapılandırma. */
export async function getEventConfiguration(db: Database, actor: Actor, eventId: string) {
  authorize(actor, "event.manage", { eventId });
  const [event] = await db.select().from(events).where(eq(events.id, eventId));
  if (!event) throw new AppError("NOT_FOUND", "Etkinlik bulunamadı.");
  const [phases, [settings], quotas, [theme], faqs] = await Promise.all([
    db.select().from(eventPhases).where(eq(eventPhases.eventId, eventId)),
    db.select().from(eventSettings).where(eq(eventSettings.eventId, eventId)),
    db.select().from(eventQuotas).where(eq(eventQuotas.eventId, eventId)),
    db.select().from(eventThemes).where(eq(eventThemes.eventId, eventId)),
    db.select().from(eventFaqs).where(eq(eventFaqs.eventId, eventId)).orderBy(asc(eventFaqs.position), asc(eventFaqs.createdAt)),
  ]);
  return { event, phases, settings, quotas, theme, faqs };
}

export type EditableSettings = Omit<typeof eventSettings.$inferInsert, "id" | "eventId" | "createdAt">;

export async function updateEventSettings(
  db: Database, actor: Actor, eventId: string,
  input: { settings: EditableSettings; capacities: Record<"programmer" | "designer", number> },
) {
  authorize(actor, "event.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const [before] = await tx.select().from(eventSettings).where(eq(eventSettings.eventId, eventId)).for("update");
    await tx.insert(eventSettings).values({ eventId, ...input.settings })
      .onConflictDoUpdate({ target: eventSettings.eventId, set: input.settings });
    for (const category of ["programmer", "designer"] as const) {
      const capacity = input.capacities[category];
      // Dolu yer sayısı kota kilidiyle aynı satırdadır; kapasite onun altına inemez.
      const saved = await tx.insert(eventQuotas).values({ eventId, category, capacity }).onConflictDoUpdate({
        target: [eventQuotas.eventId, eventQuotas.category], set: { capacity }, setWhere: sql`${eventQuotas.filled} <= ${capacity}`,
      }).returning({ id: eventQuotas.id });
      if (!saved.length) throw new AppError("CONFLICT", "Kontenjan, dolu yer sayısının altına indirilemez.");
    }
    const fields = (Object.keys(input.settings) as (keyof EditableSettings)[])
      .filter((key) => JSON.stringify(before?.[key]) !== JSON.stringify(input.settings[key]));
    await writeAudit(tx, {
      actorId: actor.userId, eventId, action: "event.settings_updated", targetTable: "event_settings", targetId: before?.id,
      changes: { fields, programmerCapacity: input.capacities.programmer, designerCapacity: input.capacities.designer },
    });
  });
}

const IMAGE_COLUMNS = { logo: "logoFileId", cover: "coverFileId", background: "backgroundFileId" } as const;
type ImageSlot = keyof typeof IMAGE_COLUMNS;

export async function updateEventTheme(
  db: Database, actor: Actor, eventId: string,
  input: { colors: ThemeColors; fontFamily: string; homeLayout: HomeLayout; images: Record<ImageSlot, { token?: string; remove: boolean }> },
) {
  authorize(actor, "event.manage", { eventId });
  const { colors } = input;
  // Okunaklılık sunucuda da denetlenir: metin iki zeminde, vurgu rengi bağlantı olarak iki zeminde okunmalı (25.10).
  const weak = contrastProblems(colors)[0];
  if (weak) throw new AppError("INVALID_INPUT", weak);
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const files: Partial<Record<(typeof IMAGE_COLUMNS)[ImageSlot], string | null>> = {};
    for (const slot of Object.keys(IMAGE_COLUMNS) as ImageSlot[]) {
      const { token, remove } = input.images[slot];
      if (token) files[IMAGE_COLUMNS[slot]] = (await claimUpload(tx, actor, { token, purpose: "theme_image", eventId })).id;
      else if (remove) files[IMAGE_COLUMNS[slot]] = null;
    }
    const values = { colors, fontFamily: input.fontFamily, homeLayout: input.homeLayout, ...files };
    await tx.insert(eventThemes).values({ eventId, ...values }).onConflictDoUpdate({ target: eventThemes.eventId, set: values });
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "event.theme_updated", targetTable: "event_themes", changes: { images: Object.keys(files) } });
  });
}

export async function saveFaq(
  db: Database, actor: Actor, eventId: string, input: { faqId: string | null; question: string; answer: string; position: number },
) {
  authorize(actor, "event.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const { faqId, ...values } = input;
    const [saved] = faqId
      ? await tx.update(eventFaqs).set(values).where(and(eq(eventFaqs.id, faqId), eq(eventFaqs.eventId, eventId))).returning({ id: eventFaqs.id })
      : await tx.insert(eventFaqs).values({ eventId, ...values }).returning({ id: eventFaqs.id });
    if (!saved) throw new AppError("NOT_FOUND", "Soru bulunamadı.");
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "event.faq_saved", targetTable: "event_faqs", targetId: saved.id });
  });
}

export async function deleteFaq(db: Database, actor: Actor, eventId: string, faqId: string) {
  authorize(actor, "event.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const [deleted] = await tx.delete(eventFaqs).where(and(eq(eventFaqs.id, faqId), eq(eventFaqs.eventId, eventId))).returning({ id: eventFaqs.id });
    if (!deleted) throw new AppError("NOT_FOUND", "Soru bulunamadı.");
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "event.faq_deleted", targetTable: "event_faqs", targetId: faqId });
  });
}
