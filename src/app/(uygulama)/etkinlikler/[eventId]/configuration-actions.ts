"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { eventPhaseType, eventStatus, eventVisibility, juryTieBreaker, quotaHeldOn, selectionTieBreaker, studentVerification } from "@/db/schema";
import { emailField, idField } from "@/lib/form-schemas";
import { parseIstanbul } from "@/lib/istanbul-time";
import { deleteFaq, saveFaq, updateEventSettings, updateEventTheme } from "@/modules/events/configuration";
import { createEvent, setEventStatus, updateEventDetails, updateEventPhases } from "@/modules/events/management";
import { HERO_STYLES, HOME_SECTIONS, THEME_FONTS, type HeroStyle, type HomeSection, type ThemeFont } from "@/modules/events/theme-options";
import { memberAction } from "@/server/action";

const nameField = z.string().trim().min(3, "En az 3 karakter yaz.").max(120, "En fazla 120 karakter yaz.");
const yearField = z.coerce.number("Yıl yaz.").int().min(2000, "2000 veya sonrası olmalı.").max(2200);
const optionalText = (max: number) => z.string().trim().max(max, `En fazla ${max} karakter yaz.`).transform((v) => v || null);
const percent = z.coerce.number("Sayı yaz.").int("Tam sayı yaz.").min(0, "0-100 arası olmalı.").max(100, "0-100 arası olmalı.");
const count = (max: number) => z.coerce.number("Sayı yaz.").int("Tam sayı yaz.").min(0, "Eksi olamaz.").max(max, `En fazla ${max} olabilir.`);
const optionalCount = (min: number, max: number) => z.literal("").transform(() => null)
  .or(z.coerce.number("Sayı yaz.").int("Tam sayı yaz.").min(min, `En az ${min} olmalı.`).max(max, `En fazla ${max} olabilir.`));
const points = z.string().trim().regex(/^\d{1,3}([.,]\d{1,2})?$/, "0-999 arası bir puan yaz.").transform((v) => v.replace(",", "."));
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Renk seç.").transform((v) => v.toLowerCase());
const keysOf = <T extends object>(object: T) => Object.keys(object) as [keyof T & string, ...(keyof T & string)[]];
const refreshEvent = () => revalidatePath("/", "layout");

export const createEventAction = memberAction(
  z.object({
    name: nameField, year: yearField, copyFromEventId: z.literal("").transform(() => null).or(idField),
    attendanceThresholdPercent: percent, lateAttendancePercent: percent, invitationResponseHours: count(720).min(1, "En az 1 saat."),
  }),
  async ({ name, year, copyFromEventId, ...settings }, actor) => {
    const event = await createEvent(getDb(), actor, { name, year, copyFromEventId, settings });
    refreshEvent();
    redirect(`/etkinlikler/${event.id}/genel`);
  },
);

export const updateDetailsAction = memberAction(
  z.object({
    eventId: idField, name: nameField, year: yearField, description: optionalText(5000), location: optionalText(300),
    contactEmail: z.literal("").transform(() => null).or(emailField), contactPhone: optionalText(40), rules: optionalText(20000),
    visibility: z.enum(eventVisibility.enumValues),
  }),
  async ({ eventId, ...input }, actor) => {
    await updateEventDetails(getDb(), actor, eventId, input);
    refreshEvent();
    return "Bilgiler kaydedildi.";
  },
);

export const setEventStatusAction = memberAction(
  z.object({ eventId: idField, status: z.enum(eventStatus.enumValues) }),
  async ({ eventId, status }, actor) => {
    await setEventStatus(getDb(), actor, eventId, status);
    refreshEvent();
    return { draft: "Etkinlik taslağa alındı.", published: "Etkinlik yayında.", archived: "Etkinlik arşivlendi." }[status];
  },
);

const dateTime = z.string().regex(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})?$/, "Tarih ve saat seç.");
export const updatePhasesAction = memberAction(
  z.object({
    eventId: idField,
    ...Object.fromEntries(eventPhaseType.enumValues.flatMap((t) => [[`${t}Start`, dateTime], [`${t}End`, dateTime]])) as Record<
      `${(typeof eventPhaseType.enumValues)[number]}${"Start" | "End"}`, typeof dateTime>,
  }).superRefine((v, ctx) => {
    for (const type of eventPhaseType.enumValues) {
      if (Boolean(v[`${type}Start`]) !== Boolean(v[`${type}End`])) {
        ctx.addIssue({ code: "custom", path: [v[`${type}Start`] ? `${type}End` : `${type}Start`], message: "Başlangıç ve bitişi birlikte gir." });
      }
    }
  }),
  async (input, actor) => {
    const phases = eventPhaseType.enumValues.filter((t) => input[`${t}Start`])
      .map((type) => ({ type, startsAt: parseIstanbul(input[`${type}Start`]), endsAt: parseIstanbul(input[`${type}End`]) }));
    await updateEventPhases(getDb(), actor, input.eventId, phases);
    refreshEvent();
    return "Tarihler kaydedildi.";
  },
);

export const updateSettingsAction = memberAction(
  z.object({
    eventId: idField, programmerCapacity: count(10000), designerCapacity: count(10000),
    attendanceThresholdPercent: percent, lateAttendancePercent: percent, invitationResponseHours: count(720).min(1, "En az 1 saat."),
    lateAfterMinutes: count(240), personalDataRetentionMonths: count(120).min(1, "En az 1 ay."), qrValidSeconds: count(600).min(20, "En az 20 saniye."),
    teamCount: optionalCount(1, 1000), programmersPerTeam: optionalCount(0, 50), designersPerTeam: optionalCount(0, 50),
    grade1: points, grade2: points, grade3: points, grade4: points, previousRejectionBonusPoints: points,
    selectionTieBreaker: z.enum(selectionTieBreaker.enumValues), quotaHeldOn: z.enum(quotaHeldOn.enumValues),
    studentVerification: z.enum(studentVerification.enumValues),
    studentEmailDomains: z.string().transform((v) => [...new Set(v.toLowerCase().split(/[\s,;]+/).map((d) => d.replace(/^@/, "")).filter(Boolean))])
      .pipe(z.array(z.string().regex(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/, "Alan adları balikesir.edu.tr biçiminde olmalı.")).min(1, "En az bir alan adı yaz.").max(20)),
    juryTieBreaker: z.enum(juryTieBreaker.enumValues),
    publicVoteRequiresLogin: z.literal("on").optional(), mediaRequiresApproval: z.literal("on").optional(),
  }),
  async ({ eventId, programmerCapacity, designerCapacity, grade1, grade2, grade3, grade4, publicVoteRequiresLogin, mediaRequiresApproval, ...settings }, actor) => {
    const grades = Object.entries({ 1: grade1, 2: grade2, 3: grade3, 4: grade4 }).map(([grade, value]) => [grade, Number(value)] as const);
    await updateEventSettings(getDb(), actor, eventId, {
      settings: { ...settings, publicVoteRequiresLogin: Boolean(publicVoteRequiresLogin), mediaRequiresApproval: Boolean(mediaRequiresApproval), gradeBonusPoints: Object.fromEntries(grades.filter(([, p]) => p > 0)) },
      capacities: { programmer: programmerCapacity, designer: designerCapacity },
    });
    refreshEvent();
    return "Ayarlar kaydedildi.";
  },
);

const sectionsField = z.string().max(2000).transform((v, ctx) => {
  try { return JSON.parse(v) as unknown; } catch { ctx.addIssue({ code: "custom", message: "Bölüm sırası okunamadı." }); return z.NEVER; }
}).pipe(z.array(z.object({ key: z.enum(keysOf(HOME_SECTIONS) as [HomeSection, ...HomeSection[]]), visible: z.boolean() })).max(20)
  .refine((list) => new Set(list.map((s) => s.key)).size === list.length, "Bölümler tekrarlanamaz."));
const upload = z.string().max(100).optional();

export const updateThemeAction = memberAction(
  z.object({
    eventId: idField, background: color, surface: color, text: color, accent: color,
    fontFamily: z.enum(keysOf(THEME_FONTS) as [ThemeFont, ...ThemeFont[]]), hero: z.enum(keysOf(HERO_STYLES) as [HeroStyle, ...HeroStyle[]]),
    sections: sectionsField, logoToken: upload, coverToken: upload, backgroundToken: upload,
    logoRemove: z.literal("on").optional(), coverRemove: z.literal("on").optional(), backgroundRemove: z.literal("on").optional(),
  }),
  async (v, actor) => {
    await updateEventTheme(getDb(), actor, v.eventId, {
      colors: { background: v.background, surface: v.surface, text: v.text, accent: v.accent },
      fontFamily: v.fontFamily, homeLayout: { hero: v.hero, sections: v.sections },
      images: {
        logo: { token: v.logoToken || undefined, remove: Boolean(v.logoRemove) },
        cover: { token: v.coverToken || undefined, remove: Boolean(v.coverRemove) },
        background: { token: v.backgroundToken || undefined, remove: Boolean(v.backgroundRemove) },
      },
    });
    refreshEvent();
    return "Tema kaydedildi.";
  },
);

export const saveFaqAction = memberAction(
  z.object({
    eventId: idField, faqId: z.literal("").transform(() => null).or(idField),
    question: z.string().trim().min(3, "Soruyu yaz.").max(300, "En fazla 300 karakter yaz."),
    answer: z.string().trim().min(1, "Cevabı yaz.").max(3000, "En fazla 3000 karakter yaz."), position: count(999),
  }),
  async ({ eventId, ...input }, actor) => {
    await saveFaq(getDb(), actor, eventId, input);
    refreshEvent();
    return "Soru kaydedildi.";
  },
);

export const deleteFaqAction = memberAction(z.object({ eventId: idField, faqId: idField }), async ({ eventId, faqId }, actor) => {
  await deleteFaq(getDb(), actor, eventId, faqId);
  refreshEvent();
  return "Soru silindi.";
});
