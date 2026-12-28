import type { Metadata } from "next";
import { FileField } from "@/components/file-field";
import { ActionForm, CheckboxField, SubmitButton } from "@/components/form";
import { StoredImage } from "@/components/stored-image";
import { getDb } from "@/db/client";
import { can } from "@/modules/auth/authorization";
import { getEventConfiguration } from "@/modules/events/configuration";
import { DEFAULT_COLORS, resolveLayout, THEME_FONTS, type ThemeFont } from "@/modules/events/theme-options";
import { orNotFound, requireEventActor } from "@/server/event-page";
import { updateThemeAction } from "../configuration-actions";
import { ThemeEditor } from "./theme-editor";

export const metadata: Metadata = { title: "Tema" };

export default async function EventThemePage({ params }: PageProps<"/etkinlikler/[eventId]/tema">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "event.manage", { eventId: id }));
  const { event, theme } = await orNotFound(getEventConfiguration(getDb(), actor, eventId));
  const layout = resolveLayout(theme?.homeLayout ?? {});
  const images = [
    { slot: "logo", label: "Logo", fileId: theme?.logoFileId }, { slot: "cover", label: "Kapak görseli", fileId: theme?.coverFileId },
    { slot: "background", label: "Arka plan deseni", fileId: theme?.backgroundFileId },
  ];
  return (
    <ActionForm action={updateThemeAction} className="grid gap-8">
      <input type="hidden" name="eventId" value={eventId} />
      <ThemeEditor eventName={event.name} colors={{ ...DEFAULT_COLORS, ...theme?.colors }} hero={layout.hero} sections={layout.sections}
        font={(theme?.fontFamily && theme.fontFamily in THEME_FONTS ? theme.fontFamily : "system") as ThemeFont} />
      <fieldset className="panel grid gap-6 md:grid-cols-3">
        <legend className="px-2 text-lg font-semibold">Görseller</legend>
        {images.map(({ slot, label, fileId }) => (
          <div key={`${slot}-${fileId}`} className="grid content-start gap-3">
            {fileId && <StoredImage fileId={fileId} alt={`Şu anki ${label.toLowerCase()}`} sizes="300px" className="h-32 w-full rounded object-contain" />}
            <FileField label={label} name={`${slot}Token`} purpose="theme_image" eventId={eventId} accept=".png,.jpg,.jpeg,.webp" hint="PNG, JPEG veya WebP, en fazla 10 MB." />
            {fileId && <CheckboxField label="Görseli kaldır" name={`${slot}Remove`} />}
          </div>
        ))}
      </fieldset>
      {event.status !== "archived" && <SubmitButton pendingText="Kaydediliyor…">Temayı kaydet</SubmitButton>}
    </ActionForm>
  );
}
