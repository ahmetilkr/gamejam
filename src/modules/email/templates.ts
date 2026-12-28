import { and, eq, isNull, or, sql } from "drizzle-orm";
import type { Database, Transaction } from "@/db/client";
import { emailTemplates } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { writeAudit } from "../audit/audit-log";
import { authorize, type Actor } from "../auth/authorization";
import { lockEditableEvent } from "../events/event-guard";
import { queueEmail } from "./outbox";

type Template = { label: string; subject: string; body: string; variables: readonly string[]; scope: "event" | "global" };
const template = <const V extends readonly string[]>(t: Omit<Template, "variables" | "scope"> & { variables: V; scope?: "event" | "global" }) =>
  ({ scope: "event" as "event" | "global", ...t });

/** Hazır metinler. Organizatör etkinliği için, sistem yöneticisi genel olarak değiştirebilir. */
export const EMAIL_TEMPLATES = {
  account_activation: template({
    label: "Hesap etkinleştirme", subject: "Hesabını etkinleştir", variables: ["ad", "baglanti", "saat"], scope: "global",
    body: "Merhaba {{ad}},\n\nHesabın açıldı. Şifreni belirlemek için bağlantıyı aç. Bağlantı {{saat}} saat geçerli ve bir kez kullanılabilir.\n\n{{baglanti}}",
  }),
  application_received: template({
    label: "Başvuru alındı", subject: "Başvurunu doğrula: {{etkinlik}}", variables: ["ad", "etkinlik", "baglanti"],
    body: "Merhaba {{ad}},\n\n{{etkinlik}} başvurun ulaştı. Tamamlamak için aşağıdaki bağlantıyı açıp e-postanı doğrula. Aynı bağlantıdan başvurunu güncelleyebilir ve sonucunu görebilirsin.\n\n{{baglanti}}\n\nBu başvuruyu sen yapmadıysan bir şey yapmana gerek yok.",
  }),
  application_link: template({
    label: "Başvuru takip bağlantısı", subject: "Başvuru bağlantın: {{etkinlik}}", variables: ["ad", "etkinlik", "baglanti"],
    body: "Merhaba {{ad}},\n\nBaşvurunu görmek veya güncellemek için bağlantıyı aç.\n\n{{baglanti}}",
  }),
  application_reminder: template({
    label: "Başvuru hatırlatması", subject: "Başvurunu tamamla: {{etkinlik}}", variables: ["ad", "etkinlik", "son_tarih"],
    body: "Merhaba {{ad}},\n\nE-postanı henüz doğrulamadığın için başvurun tamamlanmadı. Son tarih: {{son_tarih}}. Sana gönderdiğimiz doğrulama bağlantısını aç.",
  }),
  invitation: template({
    label: "Kabul ve davet", subject: "Kabul edildin: {{etkinlik}}", variables: ["ad", "etkinlik", "son_tarih", "baglanti"],
    body: "Merhaba {{ad}},\n\n{{etkinlik}} için seçildin. Yerini ayırmak için {{son_tarih}} tarihine kadar katılımını onayla veya reddet.\n\n{{baglanti}}",
  }),
  invitation_reminder: template({
    label: "Kabul onayı hatırlatması", subject: "Cevabını bekliyoruz: {{etkinlik}}", variables: ["ad", "etkinlik", "son_tarih", "baglanti"],
    body: "Merhaba {{ad}},\n\nKatılım davetine henüz cevap vermedin. {{son_tarih}} tarihinden sonra yerin yedek listedeki kişiye geçer.\n\n{{baglanti}}",
  }),
  invitation_expired: template({
    label: "Davet süresi doldu", subject: "Davetinin süresi doldu: {{etkinlik}}", variables: ["ad", "etkinlik"],
    body: "Merhaba {{ad}},\n\n{{etkinlik}} davetine süresinde cevap gelmediği için yerin yedek listeye geçti.",
  }),
  notification: template({
    label: "Bildirim (program, duyuru, hatırlatma)", subject: "{{baslik}}", variables: ["ad", "baslik", "metin", "baglanti"],
    body: "Merhaba {{ad}},\n\n{{metin}}\n\n{{baglanti}}",
  }),
  waitlisted: template({
    label: "Yedek liste", subject: "Yedek listedesin: {{etkinlik}}", variables: ["ad", "etkinlik", "sira"],
    body: "Merhaba {{ad}},\n\n{{etkinlik}} için yedek listede {{sira}}. sıradasın. Yer açılırsa sana davet göndeririz.",
  }),
  rejected: template({
    label: "Olumsuz sonuç", subject: "Başvuru sonucun: {{etkinlik}}", variables: ["ad", "etkinlik"],
    body: "Merhaba {{ad}},\n\n{{etkinlik}} için bu yıl sana yer ayıramadık. Gelecek yıl yeniden başvurursan bu başvurun öncelik olarak dikkate alınabilir.",
  }),
} as const satisfies Record<string, Template>;

export type TemplateKey = keyof typeof EMAIL_TEMPLATES;
export type TemplateVariables<K extends TemplateKey> = Record<(typeof EMAIL_TEMPLATES)[K]["variables"][number], string>;
export const isTemplateKey = (key: string): key is TemplateKey => Object.hasOwn(EMAIL_TEMPLATES, key);

const PLACEHOLDER = /\{\{\s*([a-z_]+)\s*\}\}/g;
/** Yer tutucuların dışında hiçbir şey çalıştırılmaz; e-posta düz metindir. */
export const renderTemplate = (text: string, variables: Record<string, string>) =>
  text.replace(PLACEHOLDER, (_, name: string) => variables[name] ?? "");

/** Önce etkinliğin, sonra genel, sonra hazır metin kullanılır. */
async function findTemplate(db: Database | Transaction, key: TemplateKey, eventId: string | null) {
  const [saved] = await db.select().from(emailTemplates).where(and(
    eq(emailTemplates.key, key), eventId ? or(eq(emailTemplates.eventId, eventId), isNull(emailTemplates.eventId)) : isNull(emailTemplates.eventId),
  )).orderBy(sql`${emailTemplates.eventId} nulls last`).limit(1);
  return saved ?? EMAIL_TEMPLATES[key];
}

export async function queueTemplateEmail<K extends TemplateKey>(
  tx: Transaction, input: { key: K; eventId: string | null; recipient: string; variables: TemplateVariables<K>; idempotencyKey: string },
) {
  const { subject, body } = await findTemplate(tx, input.key, input.eventId);
  await queueEmail(tx, {
    recipient: input.recipient, eventId: input.eventId, templateKey: input.key, idempotencyKey: input.idempotencyKey,
    subject: renderTemplate(subject, input.variables).replace(/[\r\n]+/g, " "), body: renderTemplate(body, input.variables),
  });
}

const authorizeTemplates = (actor: Actor, eventId: string | null) =>
  eventId ? authorize(actor, "event.manage", { eventId }) : authorize(actor, "events.create");

export async function listTemplates(db: Database, actor: Actor, eventId: string | null) {
  authorizeTemplates(actor, eventId);
  const saved = await db.select().from(emailTemplates).where(eventId ? eq(emailTemplates.eventId, eventId) : isNull(emailTemplates.eventId));
  return (Object.keys(EMAIL_TEMPLATES) as TemplateKey[]).filter((key) => !eventId || EMAIL_TEMPLATES[key].scope === "event").map((key) => {
    const own = saved.find((s) => s.key === key);
    const { label, variables, subject, body } = EMAIL_TEMPLATES[key];
    return { key, label, variables, isCustom: Boolean(own), subject: own?.subject ?? subject, body: own?.body ?? body };
  });
}

/** Boş metin, özel şablonu kaldırıp hazır metne döner. */
export async function saveTemplate(
  db: Database, actor: Actor, eventId: string | null, input: { key: TemplateKey; subject: string; body: string } | { key: TemplateKey; reset: true },
) {
  authorizeTemplates(actor, eventId);
  const { variables } = EMAIL_TEMPLATES[input.key];
  if (!("reset" in input)) {
    const used = [...`${input.subject} ${input.body}`.matchAll(PLACEHOLDER)].map((m) => m[1]);
    const unknown = used.find((name) => !(variables as readonly string[]).includes(name));
    if (unknown) throw new AppError("INVALID_INPUT", `{{${unknown}}} bu şablonda kullanılamaz.`);
    if ((variables as readonly string[]).includes("baglanti") && !input.body.includes("baglanti")) {
      throw new AppError("INVALID_INPUT", "Metinde {{baglanti}} bulunmalı; yoksa kişi işlemini tamamlayamaz.");
    }
  }
  await db.transaction(async (tx) => {
    if (eventId) await lockEditableEvent(tx, eventId);
    const where = and(eq(emailTemplates.key, input.key), eventId ? eq(emailTemplates.eventId, eventId) : isNull(emailTemplates.eventId));
    await tx.delete(emailTemplates).where(where);
    if (!("reset" in input)) await tx.insert(emailTemplates).values({ eventId, key: input.key, subject: input.subject, body: input.body });
    await writeAudit(tx, {
      actorId: actor.userId, eventId, action: "email.template_saved", targetTable: "email_templates", changes: { key: input.key, reset: "reset" in input },
    });
  });
}
