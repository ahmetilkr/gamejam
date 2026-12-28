export type ActionState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Record<string, string>;
  /** Hatada formu yeniden doldurmak için; şifre alanları buraya konmaz. */
  values?: Record<string, string>;
};
export const idleState: ActionState = { status: "idle" };
