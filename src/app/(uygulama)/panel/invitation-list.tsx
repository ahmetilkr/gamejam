import { ActionForm, ConfirmButton, SubmitButton } from "@/components/form";
import { getDb } from "@/db/client";
import { CATEGORY_LABELS, formatDateTime } from "@/lib/labels";
import { listOwnInvitations } from "@/modules/admissions/invitations";
import type { Actor } from "@/modules/auth/authorization";
import { respondToInvitationAction } from "../actions";

export async function InvitationList({ actor }: { actor: Actor }) {
  const invitations = await listOwnInvitations(getDb(), actor);
  return invitations.map((i) => (
    <section key={i.id} className="panel mb-8 border-l-4 border-l-accent" aria-labelledby={`davet-${i.id}`}>
      <h2 id={`davet-${i.id}`} className="text-xl font-semibold">{i.eventName} seni bekliyor</h2>
      <p className="mb-4">{CATEGORY_LABELS[i.category]} olarak kabul edildin. Cevabını {formatDateTime(i.expiresAt)} tarihine kadar ver; sonra yerin yedek listeye geçer.</p>
      <div className="flex flex-wrap gap-3">
        <ActionForm action={respondToInvitationAction} className="flex flex-wrap gap-2">
          <input type="hidden" name="invitationId" value={i.id} /><input type="hidden" name="answer" value="accept" />
          <SubmitButton>Katılıyorum</SubmitButton>
        </ActionForm>
        <ActionForm action={respondToInvitationAction} className="flex flex-wrap gap-2">
          <input type="hidden" name="invitationId" value={i.id} /><input type="hidden" name="answer" value="decline" />
          <ConfirmButton question="Yerin yedekteki kişiye geçer. Emin misin?">Katılamıyorum</ConfirmButton>
        </ActionForm>
      </div>
    </section>
  ));
}
