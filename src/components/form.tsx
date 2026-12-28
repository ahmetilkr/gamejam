"use client";

import { createContext, use, useActionState, useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { idleState, type ActionState } from "@/lib/action-state";

const FormState = createContext<ActionState>(idleState);
type Action = (previous: ActionState, formData: FormData) => Promise<ActionState>;

export function ActionForm({ action, children, className = "grid gap-5" }: { action: Action; children: ReactNode; className?: string }) {
  const [state, formAction] = useActionState(action, idleState);
  const formRef = useRef<HTMLFormElement>(null);
  const messageRef = useRef<HTMLParagraphElement>(null);

  // Hatada odak ilk hatalı alana, yoksa iletiye gider.
  useEffect(() => {
    if (state.status !== "error") return;
    const invalid = formRef.current?.querySelector<HTMLElement>("[aria-invalid=true]");
    (invalid ?? messageRef.current)?.focus();
  }, [state]);

  return (
    <FormState value={state}>
      <form ref={formRef} action={formAction} className={className} noValidate>
        {children}
        <p ref={messageRef} tabIndex={-1} role={state.status === "error" ? "alert" : "status"}
          className={state.message ? `notice ${state.status === "error" ? "notice-error" : "notice-success"}` : "sr-only"}>
          {state.message}
        </p>
      </form>
    </FormState>
  );
}

type FieldProps = { label: string; name: string; hint?: string } & ComponentProps<"input">;

export function Field({ label, name, hint, defaultValue, type, ...rest }: FieldProps) {
  const id = useId();
  const state = use(FormState);
  const error = state.fieldErrors?.[name];
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="font-medium">{label}</label>
      <input id={id} name={name} type={type} className="control" aria-invalid={error ? true : undefined}
        aria-describedby={describedBy} defaultValue={state.values?.[name] ?? defaultValue} {...rest} />
      {hint && <p id={`${id}-hint`} className="text-sm text-muted">{hint}</p>}
      {error && <p id={`${id}-error`} className="text-sm font-medium text-danger">{error}</p>}
    </div>
  );
}

export function SelectField({ label, name, options }: { label: string; name: string; options: { value: string; label: string }[] }) {
  const id = useId();
  const state = use(FormState);
  const error = state.fieldErrors?.[name];
  const selected = state.values?.[name] ?? "";
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="font-medium">{label}</label>
      <select key={selected} id={id} name={name} className="control" defaultValue={selected}
        aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined}>
        <option value="">Seç</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {error && <p id={`${id}-error`} className="text-sm font-medium text-danger">{error}</p>}
    </div>
  );
}

type ButtonProps = { children: ReactNode; pendingText?: string; variant?: "primary" | "quiet" | "danger"; label?: string };

export function SubmitButton({ children, pendingText = "Bekle…", variant = "primary", label }: ButtonProps) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={`button button-${variant}`} aria-disabled={pending} aria-label={label}
      onClick={(event) => { if (pending) event.preventDefault(); }}>
      {pending ? pendingText : children}
    </button>
  );
}

/** Geri alınması zor işlemde ikinci bir onay ister. JavaScript yoksa doğrudan gönderilir. */
export function ConfirmButton({ children, question, label }: { children: ReactNode; question: string; label?: string }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="submit" className="button button-quiet" aria-label={label}
        onClick={(event) => { event.preventDefault(); setAsking(true); }}>
        {children}
      </button>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-2" role="group" aria-label={question}>
      <span className="text-sm">{question}</span>
      <SubmitButton variant="danger">Evet</SubmitButton>
      <button type="button" className="button button-quiet" autoFocus onClick={() => setAsking(false)}>Vazgeç</button>
    </span>
  );
}
