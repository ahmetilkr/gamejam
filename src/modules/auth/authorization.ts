import type { eventRoles } from "@/db/schema";
import { AppError } from "@/lib/errors";

export type EventRole = (typeof eventRoles.$inferSelect)["role"];

/** İsteği yapan kişi. Her istekte veritabanından okunur; iptal edilmiş roller içinde bulunmaz. */
export type Actor = {
  userId: string;
  sessionId: string;
  fullName: string;
  email: string;
  isSystemAdmin: boolean;
  mustChangePassword: boolean;
  /** İki aşamalı giriş zorunlu tutulmuş ama kişi henüz açmamış. */
  mustEnableTwoFactor: boolean;
  roles: { eventId: string; role: EventRole }[];
};

/** Beklenen hesap adımı tamamlanana kadar hiçbir yetki kullanılamaz. */
export const isRestricted = (actor: Actor) => actor.mustChangePassword || actor.mustEnableTwoFactor;

/** Her yetkinin hangi kaynağa bakarak verildiği. */
type Resources = {
  "users.manage": void;
  "events.viewAll": void;
  "event.view": { eventId: string };
  "events.create": void;
  "event.manage": { eventId: string };
  "applications.review": { eventId: string };
  "event.team.view": { eventId: string };
  /** Etkin katılımcı kaydı ayrıca veritabanından doğrulanır. */
  "event.participate": { eventId: string };
  "training.manage": { eventId: string };
  /** Eğitim verebilme; belirli bir eğitime atanmış olma ayrıca denetlenir. */
  "training.teach": { eventId: string };
  "payroll.manage": { eventId: string };
  /** Takım, yarışma, oyun yayını, jüri ve sonuç yönetimi. */
  "competition.manage": { eventId: string };
  "support.answer": { eventId: string };
  /** Yalnızca jüri; organizatör puan veremez. */
  "jury.evaluate": { eventId: string };
  "event.role.manage": { eventId: string; role: EventRole };
  "session.revoke": { ownerId: string };
};
export type Permission = keyof Resources;

/** Organizatör kendi düzeyinde veya katılımcı düzeyinde yetki dağıtamaz. */
const ROLES_MANAGED_BY_ORGANIZER: readonly EventRole[] = ["instructor", "assistant_instructor", "jury"];

const hasRole = (actor: Actor, eventId: string, ...roles: EventRole[]) =>
  actor.roles.some((r) => r.eventId === eventId && (roles.length === 0 || roles.includes(r.role)));

const rules: { [P in Permission]: (actor: Actor, resource: Resources[P]) => boolean } = {
  "users.manage": (actor) => actor.isSystemAdmin,
  "events.viewAll": (actor) => actor.isSystemAdmin,
  "event.view": (actor, { eventId }) => actor.isSystemAdmin || hasRole(actor, eventId),
  "events.create": (actor) => actor.isSystemAdmin,
  "event.manage": (actor, { eventId }) => actor.isSystemAdmin || hasRole(actor, eventId, "organizer"),
  "applications.review": (actor, { eventId }) => actor.isSystemAdmin || hasRole(actor, eventId, "organizer"),
  "event.team.view": (actor, { eventId }) => actor.isSystemAdmin || hasRole(actor, eventId, "organizer"),
  "event.participate": (actor, { eventId }) => hasRole(actor, eventId, "participant"),
  "training.manage": (actor, { eventId }) => actor.isSystemAdmin || hasRole(actor, eventId, "organizer"),
  "training.teach": (actor, { eventId }) => hasRole(actor, eventId, "instructor", "assistant_instructor"),
  "payroll.manage": (actor, { eventId }) => actor.isSystemAdmin || hasRole(actor, eventId, "organizer"),
  "competition.manage": (actor, { eventId }) => actor.isSystemAdmin || hasRole(actor, eventId, "organizer"),
  "support.answer": (actor, { eventId }) => actor.isSystemAdmin || hasRole(actor, eventId, "organizer", "instructor", "assistant_instructor"),
  "jury.evaluate": (actor, { eventId }) => hasRole(actor, eventId, "jury"),
  "event.role.manage": (actor, { eventId, role }) => actor.isSystemAdmin
    || (hasRole(actor, eventId, "organizer") && ROLES_MANAGED_BY_ORGANIZER.includes(role)),
  "session.revoke": (actor, { ownerId }) => actor.userId === ownerId,
};

type Args<P extends Permission> = Resources[P] extends void ? [] : [resource: Resources[P]];

/** Tanımlı bir kural açıkça izin vermiyorsa sonuç rettir. */
export function can<P extends Permission>(actor: Actor | null, permission: P, ...args: Args<P>): boolean {
  if (!actor || isRestricted(actor) || !Object.hasOwn(rules, permission)) return false;
  return rules[permission](actor, args[0] as Resources[P]) === true;
}

/** En az bir etkinliği yönetiyor mu; hangi etkinlikleri göreceği sorguda ayrıca süzülür. */
export const managesAnyEvent = (actor: Actor) => can(actor, "events.viewAll") || actor.roles.some((r) => can(actor, "event.manage", { eventId: r.eventId }));

export function authorize<P extends Permission>(actor: Actor | null, permission: P, ...args: Args<P>) {
  if (!can(actor, permission, ...args)) throw new AppError("FORBIDDEN", "Bu işlem için yetkin yok.");
}
