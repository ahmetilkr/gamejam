"use client";

import { createContext, Fragment, use, useActionState, useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { idleState, type ActionState } from "@/lib/action-state";
import { showToast } from "./toaster";

const FormState = createContext<ActionState>(idleState);
type Action = (previous: ActionState, formData: FormData) => Promise<ActionState>;

export function ActionForm({ action, children, className = "grid gap-5", clearOnSuccess = false, keepMessage = false }: {
  action: Action; children: ReactNode; className?: string;
  /** Yeni kayıt formları kayıttan sonra boşalır; düzenleme formları yazılanı korur. */
  clearOnSuccess?: boolean;
  /** Başarı iletisi geçici bildirim yerine formun altında kalır. */
  keepMessage?: boolean;
}) {
  const [round, setRound] = useState(0);
  const [state, formAction] = useActionState(async (previous: ActionState, formData: FormData) => {
    const result = await action(previous, formData);
    if (result.status === "success") {
      if (result.message && !keepMessage) showToast(result.message);
      if (clearOnSuccess) setRound((n) => n + 1);
    }
    return result;
  }, idleState);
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
      {/* React işlemden sonra formu ilk değerlerine döndürür; bu, seçilen değerleri ekranda yanlış gösterirdi. */}
      <form ref={formRef} action={formAction} className={className} onReset={(event) => event.preventDefault()} noValidate>
        <Fragment key={round}>{children}</Fragment>
        {state.status === "error" && <p ref={messageRef} tabIndex={-1} role="alert" className="notice notice-error">{state.message}</p>}
        {keepMessage && state.status === "success" && <p role="status" className="notice notice-success">{state.message}</p>}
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

export function TextAreaField({ label, name, hint, defaultValue, rows = 5, ...rest }: { label: string; name: string; hint?: string } & ComponentProps<"textarea">) {
  const id = useId();
  const state = use(FormState);
  const error = state.fieldErrors?.[name];
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="font-medium">{label}</label>
      <textarea id={id} name={name} rows={rows} className="control" aria-invalid={error ? true : undefined}
        aria-describedby={[hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined}
        defaultValue={state.values?.[name] ?? defaultValue} {...rest} />
      {hint && <p id={`${id}-hint`} className="text-sm text-muted">{hint}</p>}
      {error && <p id={`${id}-error`} className="text-sm font-medium text-danger">{error}</p>}
    </div>
  );
}

export function CheckboxField({ label, name, hint, defaultChecked, value = "on" }: { label: string; name: string; hint?: string; defaultChecked?: boolean; value?: string }) {
  const id = useId();
  return (
    <div className="grid gap-0.5">
      <label className="flex min-h-11 items-center gap-3 font-medium">
        <input type="checkbox" name={name} value={value} defaultChecked={defaultChecked} className="size-5 accent-accent"
          aria-describedby={hint ? `${id}-hint` : undefined} />
        {label}
      </label>
      {hint && <p id={`${id}-hint`} className="text-sm text-muted">{hint}</p>}
    </div>
  );
}

export function SelectField({ label, name, options, defaultValue = "", placeholder = "Seç", hint }: {
  label: string; name: string; options: { value: string; label: string }[]; defaultValue?: string;
  /** `null` ise boş seçenek gösterilmez. */
  placeholder?: string | null; hint?: string;
}) {
  const id = useId();
  const state = use(FormState);
  const error = state.fieldErrors?.[name];
  const selected = state.values?.[name] ?? defaultValue;
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="font-medium">{label}</label>
      <select key={selected} id={id} name={name} className="control" defaultValue={selected}
        aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined}>
        {placeholder !== null && <option value="">{placeholder}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {hint && <p className="text-sm text-muted">{hint}</p>}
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

/** Geri alınması zor işlemde ikinci bir onay ister. */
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
