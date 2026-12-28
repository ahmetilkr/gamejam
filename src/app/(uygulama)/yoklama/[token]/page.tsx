import type { Metadata } from "next";
import { ActionForm, SubmitButton } from "@/components/form";
import { requireActor } from "@/server/request";
import { checkInAction } from "../actions";

export const metadata: Metadata = { title: "Yoklama", referrer: "no-referrer" };

export default async function CheckInPage({ params }: PageProps<"/yoklama/[token]">) {
  await requireActor();
  return (
    <div className="max-w-md">
      <h1 className="mb-4 text-3xl font-bold">Yoklama</h1>
      <ActionForm action={checkInAction} keepMessage>
        <input type="hidden" name="token" value={(await params).token} />
        <SubmitButton pendingText="Kaydediliyor…">Buradayım</SubmitButton>
      </ActionForm>
    </div>
  );
}
