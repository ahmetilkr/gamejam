"use client";

import { useId, useRef, useState } from "react";
import { useFieldError } from "./form";

type Props = {
  label: string;
  /** Formda yükleme belirtecini taşıyan gizli alanın adı. */
  name: string;
  purpose: string;
  eventId: string;
  accept: string;
  hint?: string;
  required?: boolean;
  onUploaded?: () => void;
};
type State = { status: "idle" | "uploading" | "done" | "error"; percent: number; text: string; token: string };
const idle: State = { status: "idle", percent: 0, text: "", token: "" };

/** Dosya seçilir seçilmez yüklenir ve ilerlemesi gösterilir; form kaydedilince kayda bağlanır. */
export function FileField({ label, name, purpose, eventId, accept, hint, required, onUploaded }: Props) {
  const id = useId();
  const request = useRef<XMLHttpRequest | null>(null);
  const [state, setState] = useState<State>(idle);
  const error = useFieldError(name);

  function upload(file: File | undefined) {
    request.current?.abort();
    if (!file) return setState(idle);
    const xhr = new XMLHttpRequest();
    request.current = xhr;
    setState({ ...idle, status: "uploading", text: `${file.name} yükleniyor` });
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) setState((s) => ({ ...s, percent: Math.round((e.loaded / e.total) * 100) }));
    };
    xhr.onload = () => {
      let body: { token?: string; message?: string; name?: string } = {};
      try { body = JSON.parse(xhr.responseText); } catch { /* aşağıdaki genel ileti gösterilir */ }
      if (xhr.status === 201 && body.token) {
        setState({ status: "done", percent: 100, text: `${body.name} hazır. Formu kaydedince eklenecek.`, token: body.token });
        onUploaded?.();
      } else {
        setState({ ...idle, status: "error", text: body.message ?? "Dosya yüklenemedi. Tekrar dene." });
      }
    };
    xhr.onerror = () => setState({ ...idle, status: "error", text: "Bağlantı kesildi. Dosyayı yeniden seç." });
    const query = new URLSearchParams({ amac: purpose, etkinlik: eventId, ad: file.name });
    xhr.open("POST", `/api/dosyalar?${query}`);
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    xhr.send(file);
  }

  return (
    <div className="grid gap-1.5" data-uploading={state.status === "uploading" ? "" : undefined}>
      <label htmlFor={id} className="font-medium">{label}</label>
      <input id={id} type="file" accept={accept} data-name={name} className="control file:mr-3 file:font-semibold" required={required}
        aria-invalid={state.status === "error" || error ? true : undefined} aria-describedby={`${id}-state`} onChange={(e) => upload(e.target.files?.[0])} />
      <input type="hidden" name={name} value={state.token} />
      {error && <p className="text-sm font-medium text-danger">{error}</p>}
      {hint && <p className="text-sm text-muted">{hint}</p>}
      {state.status === "uploading" && <progress className="w-full accent-accent" max={100} value={state.percent} aria-label={`${label} yükleme ilerlemesi`} />}
      <p id={`${id}-state`} role={state.status === "error" ? "alert" : "status"}
        className={`text-sm ${state.status === "error" ? "font-medium text-danger" : "text-muted"}`}>
        {state.text}{state.status === "uploading" && ` (%${state.percent})`}
      </p>
    </div>
  );
}
