"use client";

import { createContext, Fragment, use, useActionState, useId, useLayoutEffect, useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { idleState, type ActionState } from "@/lib/action-state";
import { showToast } from "./toaster";

const FormState = createContext<ActionState>(idleState);
/** Kendi alanını çizen bileşenler hatayı buradan okur. */
export const useFieldError = (name: string) => use(FormState).fieldErrors?.[name];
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
  const [clientErrors, setClientErrors] = useState<Record<string, string> | null>(null);
  /** Düzeltilen alanın hatası yeniden göndermeden kalkar. */
  const [fixed, setFixed] = useState<string[]>([]);
  const formRef = useRef<HTMLFormElement>(null);
  const messageRef = useRef<HTMLParagraphElement>(null);

  /** Sunucudan önce tarayıcıda denetlenir; sunucu aynı kuralları yeniden uygular. */
  function validate(event: FormEvent<HTMLFormElement>) {
    setFixed([]);
    const errors: Record<string, string> = {};
    for (const element of event.currentTarget.elements) {
      if (!(element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement)) continue;
      const key = fieldKey(element);
      if (key && !element.validity.valid) errors[key] ??= describeValidity(element);
    }
    if (event.currentTarget.querySelector("[data-uploading]")) errors._ = "";
    if (!Object.keys(errors).length) return setClientErrors(null);
    event.preventDefault();
    setClientErrors(errors);
  }
  const isUploading = clientErrors !== null && "_" in clientErrors;
  const latest: ActionState = clientErrors
    ? { status: "error", message: isUploading ? "Dosya yüklemesi bitince tekrar gönder." : "İşaretli alanları düzelt.", fieldErrors: clientErrors } : state;
  const remaining = Object.entries(latest.fieldErrors ?? {}).filter(([key]) => !fixed.includes(key));
  const shown: ActionState = latest.fieldErrors && !remaining.length ? idleState : { ...latest, fieldErrors: Object.fromEntries(remaining) };
  function markFixed({ target }: FormEvent<HTMLFormElement>) {
    if (!latest.fieldErrors || !(target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement)) return;
    const key = fieldKey(target);
    if (target.validity.valid && key in latest.fieldErrors && !fixed.includes(key)) setFixed([...fixed, key]);
  }

  // Hatada odak ilk hatalı alana, yoksa iletiye gider. İletiyle aynı anda taşınır; sonradan taşınırsa o arada yazılan kaybolur.
  useLayoutEffect(() => {
    if (state.status !== "error" && !clientErrors) return;
    const invalid = formRef.current?.querySelector<HTMLElement>("[aria-invalid=true]");
    (invalid ?? messageRef.current)?.focus();
  }, [state, clientErrors]);

  return (
    <FormState value={shown}>
      {/* React işlemden sonra formu ilk değerlerine döndürür; bu, seçilen değerleri ekranda yanlış gösterirdi. */}
      <form ref={formRef} action={formAction} className={className} onReset={(event) => event.preventDefault()}
        onSubmit={validate} onInput={markFixed} noValidate>
        <Fragment key={round}>{children}</Fragment>
        {shown.status === "error" && <p ref={messageRef} tabIndex={-1} role="alert" className="notice notice-error">{shown.message}</p>}
        {keepMessage && state.status === "success" && <p role="status" className="notice notice-success">{state.message}</p>}
      </form>
    </FormState>
  );
}

const fieldKey = (element: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) => element.name || element.dataset.name || "";

function describeValidity({ validity, validationMessage }: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) {
  if (validity.valueMissing) return "Bu alan zorunlu.";
  if (validity.typeMismatch) return "Geçerli bir değer yaz.";
  if (validity.badInput) return "Sayı yaz.";
  return validationMessage || "Geçerli bir değer yaz.";
}

type FieldProps = { label: string; name: string; hint?: string; /** Şifre alanına "Göster" düğmesi ekler. */ canReveal?: boolean } & ComponentProps<"input">;

export function Field({ label, name, hint, defaultValue, type, canReveal = false, ...rest }: FieldProps) {
  const id = useId();
  const [isRevealed, setRevealed] = useState(false);
  const state = use(FormState);
  const error = state.fieldErrors?.[name];
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="font-medium">{label}</label>
      <div className="relative">
        <input id={id} name={name} type={isRevealed ? "text" : type} className={canReveal ? "control pr-24!" : "control"} aria-invalid={error ? true : undefined}
          aria-describedby={describedBy} defaultValue={state.values?.[name] ?? defaultValue} {...rest} />
        {canReveal && (
          <button type="button" aria-pressed={isRevealed} aria-controls={id} onClick={() => setRevealed(!isRevealed)}
            className="absolute inset-y-0.5 right-0.5 cursor-pointer px-3 text-sm font-semibold text-accent">Göster</button>
        )}
      </div>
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

export function CheckboxField({ label, name, hint, defaultChecked, value = "on", required }: {
  label: ReactNode; name: string; hint?: string; defaultChecked?: boolean; value?: string; required?: boolean;
}) {
  const id = useId();
  const error = use(FormState).fieldErrors?.[name];
  return (
    <div className="grid gap-0.5">
      <label className="flex min-h-11 items-center gap-3 font-medium">
        <input type="checkbox" name={name} value={value} defaultChecked={defaultChecked} required={required} className="size-5 shrink-0 accent-accent"
          aria-invalid={error ? true : undefined} aria-describedby={[hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined} />
        <span>{label}</span>
      </label>
      {hint && <p id={`${id}-hint`} className="text-sm text-muted">{hint}</p>}
      {error && <p id={`${id}-error`} className="text-sm font-medium text-danger">{error}</p>}
    </div>
  );
}

export type SelectOption = { value: string; label: string; group?: string };

export function SelectField({ label, name, options, defaultValue = "", placeholder = "Seç", hint, required }: {
  label: string; name: string; options: SelectOption[]; defaultValue?: string; required?: boolean;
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
      <select key={selected} id={id} name={name} className="control" defaultValue={selected} required={required}
        aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined}>
        {placeholder !== null && <option value="">{placeholder}</option>}
        {Object.entries(Object.groupBy(options, (o) => o.group ?? "")).map(([group, list]) => {
          const items = list!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>);
          return group ? <optgroup key={group} label={group}>{items}</optgroup> : items;
        })}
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
