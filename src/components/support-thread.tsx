import { replySupportAction, resolveSupportAction } from "@/app/(uygulama)/etkinlikler/[eventId]/competition-actions";
import { formatDateTime, SUPPORT_STATUS_LABELS } from "@/lib/labels";
import type { listSupportRequests } from "@/modules/jam/support";
import { ActionForm, SubmitButton, TextAreaField } from "./form";

type Request = Awaited<ReturnType<typeof listSupportRequests>>[number];

export function SupportThread({ request: r, showTeam, canReply }: { request: Request; showTeam?: boolean; canReply: boolean }) {
  return (
    <li className="panel">
      <h3 className="text-lg font-semibold">{showTeam && `${r.team}: `}{r.subject}</h3>
      <p className="mb-3 text-muted">{SUPPORT_STATUS_LABELS[r.status]}{r.assignee && `, ilgilenen: ${r.assignee}`}</p>
      <ul className="grid gap-3">
        {r.messages.map((m) => <li key={m.id} className="border-l-2 border-rule pl-3"><p className="whitespace-pre-line">{m.body}</p><p className="text-sm text-muted">{m.author}, {formatDateTime(m.createdAt)}</p></li>)}
      </ul>
      {canReply && r.status !== "resolved" && <>
        <ActionForm action={replySupportAction} clearOnSuccess className="mt-4 grid gap-3">
          <input type="hidden" name="requestId" value={r.id} />
          <TextAreaField label="Mesaj" name="body" rows={2} required maxLength={4000} />
          <SubmitButton variant="quiet">Gönder</SubmitButton>
        </ActionForm>
        <ActionForm action={resolveSupportAction} className="mt-3"><input type="hidden" name="requestId" value={r.id} /><SubmitButton variant="quiet" label={`${r.subject} çözüldü`}>Çözüldü</SubmitButton></ActionForm>
      </>}
    </li>
  );
}
