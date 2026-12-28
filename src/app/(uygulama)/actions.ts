"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { eventRole } from "@/db/schema";
import { getEnv } from "@/env";
import { emailField, fullNameField, idField, passwordField } from "@/lib/form-schemas";
import { respondToInvitation } from "@/modules/admissions/invitations";
import { changePassword } from "@/modules/auth/change-password";
import { revokeOwnSessions, revokeSession } from "@/modules/auth/sessions";
import { grantEventRole, revokeEventRole } from "@/modules/events/team-roles";
import { markRead } from "@/modules/notifications/notify";
import { createUser, resendActivation, setUserStatus } from "@/modules/users/administration";
import { updateOwnProfile } from "@/modules/users/profile";
import { memberAction } from "@/server/action";
import { clearSessionCookie, getClientInfo, setSessionCookie } from "@/server/request";

export const updateProfileAction = memberAction(
  z.object({
    fullName: fullNameField,
    phone: z.string().trim().regex(/^(\+?[0-9 ()-]{7,20})?$/, "Geçerli bir telefon yaz veya boş bırak."),
  }),
  async ({ fullName, phone }, actor) => {
    await updateOwnProfile(getDb(), actor, { fullName, phone: phone || null });
    refresh();
    return "Profil kaydedildi.";
  },
);

export const changePasswordAction = memberAction(
  z.object({ currentPassword: passwordField, newPassword: passwordField, newPasswordRepeat: z.string() })
    .refine((v) => v.newPassword === v.newPasswordRepeat, { path: ["newPasswordRepeat"], message: "Şifreler aynı değil." }),
  async (input, actor) => {
    await setSessionCookie(await changePassword(getDb(), actor, input, await getClientInfo()));
    revalidatePath("/", "layout");
    if (actor.mustChangePassword) redirect("/panel");
    return "Şifre değiştirildi. Diğer cihazlardaki oturumlar kapatıldı.";
  },
  { allowPasswordChange: true },
);

export const revokeSessionAction = memberAction(z.object({ sessionId: idField }), async ({ sessionId }, actor) => {
  await revokeSession(getDb(), actor, sessionId);
  refresh();
  return "Oturum kapatıldı.";
});

export const revokeSessionsAction = memberAction(
  z.object({ scope: z.enum(["others", "all"]) }),
  async ({ scope }, actor) => {
    await revokeOwnSessions(getDb(), actor, { keepCurrent: scope === "others" });
    if (scope === "all") {
      await clearSessionCookie();
      revalidatePath("/", "layout");
      redirect("/giris");
    }
    refresh();
    return "Diğer oturumlar kapatıldı.";
  },
);

export const createUserAction = memberAction(
  z.object({ fullName: fullNameField, email: emailField }),
  async (input, actor) => {
    await createUser(getDb(), actor, input, getEnv().APP_URL);
    refresh();
    return "Hesap açıldı, etkinleştirme bağlantısı e-posta kuyruğuna eklendi.";
  },
);

export const resendActivationAction = memberAction(z.object({ userId: idField }), async ({ userId }, actor) => {
  await resendActivation(getDb(), actor, userId, getEnv().APP_URL);
  return "Yeni bağlantı e-posta kuyruğuna eklendi.";
});

export const setUserStatusAction = memberAction(
  z.object({ userId: idField, status: z.enum(["active", "inactive"]) }),
  async ({ userId, status }, actor) => {
    await setUserStatus(getDb(), actor, userId, status);
    refresh();
    return status === "active" ? "Hesap etkinleştirildi." : "Hesap pasifleştirildi, açık oturumları kapatıldı.";
  },
);

export const grantRoleAction = memberAction(
  z.object({ eventId: idField, email: emailField, role: z.enum(eventRole.enumValues, "Rol seç.") }),
  async (input, actor) => {
    await grantEventRole(getDb(), actor, input);
    refresh();
    return "Rol verildi.";
  },
);

export const revokeRoleAction = memberAction(
  z.object({ eventId: idField, eventRoleId: idField }),
  async (input, actor) => {
    await revokeEventRole(getDb(), actor, input);
    refresh();
    return "Rol kaldırıldı.";
  },
);

export const respondToInvitationAction = memberAction(z.object({ invitationId: idField, answer: z.enum(["accept", "decline"]) }), async ({ invitationId, answer }, actor) => {
  await respondToInvitation(getDb(), actor, invitationId, answer === "accept", getEnv().APP_URL);
  revalidatePath("/", "layout");
  return answer === "accept" ? "Katılımın onaylandı. Hoş geldin!" : "Cevabın kaydedildi.";
});

export const openNotificationAction = memberAction(z.object({ notificationId: idField }), async ({ notificationId }, actor) => {
  const href = await markRead(getDb(), actor, notificationId);
  revalidatePath("/", "layout");
  if (href) redirect(href);
  return "Okundu sayıldı.";
});
export const readAllNotificationsAction = memberAction(z.object({}), async (_input, actor) => {
  await markRead(getDb(), actor, null);
  revalidatePath("/", "layout");
  return "Bütün bildirimler okundu sayıldı.";
});
