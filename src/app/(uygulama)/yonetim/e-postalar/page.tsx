import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { TemplateList } from "@/components/template-list";
import { getDb } from "@/db/client";
import { can } from "@/modules/auth/authorization";
import { listTemplates } from "@/modules/email/templates";
import { requireActorWho } from "@/server/request";

export const metadata: Metadata = { title: "E-posta metinleri" };

export default async function GlobalTemplatesPage() {
  const actor = await requireActorWho((a) => can(a, "events.create"));
  const templates = await listTemplates(getDb(), actor, null);
  return (
    <>
      <PageHeader title="E-posta metinleri">Kendi metnini yazmamış bütün etkinliklerde kullanılır.</PageHeader>
      <TemplateList eventId={null} templates={templates} />
    </>
  );
}
