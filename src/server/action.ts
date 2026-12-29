import "server-only";
import { redirect, unstable_rethrow } from "next/navigation";
import type { z } from "zod";
import type { ActionState } from "@/lib/action-state";
import { AppError, FieldErrors } from "@/lib/errors";
import { logUnexpectedError } from "@/lib/log-error";
import type { Actor } from "@/modules/auth/authorization";
import { assertSameOrigin, getActor, redirectToPendingStep, type AccountStep } from "./request";

type Handler<S extends z.ZodType, C> = (input: z.output<S>, context: C) => Promise<string | void | Pick<ActionState, "message" | "recoveryCodes">>;
type Action = (previous: ActionState, formData: FormData) => Promise<ActionState>;

const isSecretField = (name: string) => /password|token|^code$/i.test(name);

/** Bütün yazma işlemleri buradan geçer: kaynak denetimi, veri doğrulama ve güvenli hata. */
function createAction<S extends z.ZodType, C>(
  schema: S, getContext: () => Promise<C>, handler: Handler<S, C>,
): Action {
  return async (_previous, formData) => {
    const entries = [...formData]
      .filter((entry): entry is [string, string] => typeof entry[1] === "string" && !entry[0].startsWith("$ACTION"));
    // Adı "[]" ile biten alanlar liste olarak okunur, diğerleri tek değerdir.
    const raw: Record<string, string | string[]> = Object.fromEntries(entries.filter(([name]) => !name.endsWith("[]")));
    for (const [name, value] of entries) {
      if (name.endsWith("[]")) ((raw[name.slice(0, -2)] ??= []) as string[]).push(value);
    }
    const values = Object.fromEntries(entries.filter(([name]) => !name.endsWith("[]") && !isSecretField(name)));
    try {
      await assertSameOrigin();
      const context = await getContext();
      const parsed = schema.safeParse(raw);
      if (!parsed.success) {
        const fieldErrors: Record<string, string> = {};
        for (const issue of parsed.error.issues) fieldErrors[issue.path.join(".")] ??= issue.message;
        return { status: "error", message: "İşaretli alanları düzelt.", fieldErrors, values };
      }
      const result = await handler(parsed.data, context);
      return { status: "success", ...(typeof result === "string" ? { message: result } : result) };
    } catch (error) {
      unstable_rethrow(error); // redirect ve notFound hata değildir
      if (error instanceof FieldErrors) return { status: "error", message: "İşaretli alanları düzelt.", fieldErrors: error.fields, values };
      if (error instanceof AppError) return { status: "error", message: error.message, values };
      logUnexpectedError("server action", error);
      return { status: "error", message: "Beklenmeyen bir hata oluştu. Biraz sonra tekrar dene.", values };
    }
  };
}

/** Giriş gerektirmeyen işlem. */
export const publicAction = <S extends z.ZodType>(schema: S, handler: Handler<S, void>) =>
  createAction(schema, async () => {}, handler);

/** Giriş gerektiren işlem. Yetki, çağrılan modül fonksiyonunda ayrıca denetlenir. */
export const memberAction = <S extends z.ZodType>(
  schema: S, handler: Handler<S, Actor>, options: AccountStep = {},
) => createAction(schema, async () => {
  const actor = await getActor();
  if (!actor) redirect("/giris");
  redirectToPendingStep(actor, options);
  return actor;
}, handler);
