import type { Metadata } from "next";
import Link from "next/link";
import { FileField } from "@/components/file-field";
import { ActionForm, Field, SelectField, SubmitButton, TextAreaField } from "@/components/form";
import { MediaCard } from "@/components/media-card";
import { Pagination } from "@/components/pagination";
import { TagPicker } from "@/components/tag-picker";
import { getDb } from "@/db/client";
import { dayRange } from "@/lib/day-range";
import { MEDIA_VISIBILITY_LABELS, toOptions } from "@/lib/labels";
import { readParams } from "@/lib/search-params";
import { can } from "@/modules/auth/authorization";
import { listAlbums, listPosts, listTaggable, MAX_ITEMS } from "@/modules/media/media";
import { requireEventActor } from "@/server/event-page";
import { createPostAction, saveAlbumAction } from "../support-actions";

export const metadata: Metadata = { title: "Medya" };
const ACCEPT = "image/jpeg,image/png,image/webp,video/mp4,video/webm";

export default async function MediaPage({ params, searchParams }: PageProps<"/etkinlikler/[eventId]/medya">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "event.view", { eventId: id }));
  const read = readParams(await searchParams);
  const db = getDb();
  const [albums, taggable] = await Promise.all([listAlbums(db, actor, eventId), listTaggable(db, actor, eventId)]);
  const albumId = read.oneOf("album", albums.map((a) => a.id));
  const manages = can(actor, "event.manage", { eventId });
  const status = manages ? read.oneOf("durum", ["pending", "rejected"] as const) : undefined;
  const range = dayRange(read.text("ilk"), read.text("son"));
  const { posts, total, page, pageCount } = await listPosts(db, actor, { eventId, albumId, status, ...range, page: read.page() });
  const albumOptions = albums.map((a) => ({ value: a.id, label: a.title }));
  const visibilities = toOptions(MEDIA_VISIBILITY_LABELS);
  return (
    <div className="grid gap-8">
      <div className="flex flex-wrap gap-4">
        <Link href={`/duvar/${eventId}`} className="button button-quiet">Paylaşım duvarını aç</Link>
        {manages && <Link href={`/etkinlikler/${eventId}/medya/denetim`} className="button button-quiet">Bildirilen paylaşımlar</Link>}
      </div>
      <details className="panel">
        <summary className="min-h-11 cursor-pointer py-2 text-xl font-semibold">Fotoğraf veya video paylaş</summary>
        <ActionForm action={createPostAction} clearOnSuccess className="mt-4 grid max-w-2xl gap-5">
          <input type="hidden" name="eventId" value={eventId} />
          <FileField label="Dosya" name="file1Token" purpose="media" eventId={eventId} accept={ACCEPT} required hint="Fotoğraf en fazla 40 megapiksel, video MP4 veya WebM. Dosya sınırı 200 MB." />
          <Field label="Ne zaman çekildi" name="taken1" type="datetime-local" required hint="Galeride bu saatte görünür. Tam hatırlamıyorsan yaklaşık yaz." />
          <Field label="Dosyada ne görünüyor" name="alt1" maxLength={200} hint="Görmeyenler için kısa anlatım." />
          <details>
            <summary className="min-h-11 cursor-pointer py-2">Başka dosya ekle</summary>
            <div className="grid gap-5">{Array.from({ length: MAX_ITEMS - 1 }, (_, i) => i + 2).map((n) => <div key={n} className="grid gap-3"><FileField label={`${n}. dosya`} name={`file${n}Token`} purpose="media" eventId={eventId} accept={ACCEPT} /><Field label={`${n}. dosya ne zaman çekildi`} name={`taken${n}`} type="datetime-local" hint="Boş bırakırsan ilk dosyayla aynı sayılır." /><Field label={`${n}. dosyada ne görünüyor`} name={`alt${n}`} maxLength={200} /></div>)}</div>
          </details>
          <TextAreaField label="Açıklama" name="caption" rows={3} maxLength={1000} />
          {albums.length > 0 && <SelectField label="Albüm" name="albumId" placeholder="Albümsüz" options={albumOptions} />}
          <SelectField label="Kim görsün" name="visibility" placeholder={null} defaultValue="event_members" options={visibilities} />
          <TagPicker label="Kişi etiketle" name="userIds[]" options={taggable.people.map((p) => ({ id: p.id, label: p.fullName }))} />
          {taggable.teams.length > 0 && <TagPicker label="Takım etiketle" name="teamIds[]" options={taggable.teams.map((t) => ({ id: t.id, label: t.name }))} />}
          <SubmitButton>Paylaş</SubmitButton>
        </ActionForm>
      </details>
      <form className="flex flex-wrap items-end gap-4">
        {albums.length > 0 && <SelectField label="Albüm" name="album" placeholder="Hepsi" defaultValue={albumId} options={albumOptions} />}
        <Field label="İlk gün" name="ilk" type="date" defaultValue={read.text("ilk")} />
        <Field label="Son gün" name="son" type="date" defaultValue={read.text("son")} />
        {manages && <SelectField label="Durum" name="durum" placeholder="Hepsi" defaultValue={status} options={[{ value: "pending", label: "Onay bekleyenler" }, { value: "rejected", label: "Kaldırılanlar" }]} />}
        <button className="button button-quiet">Süz</button>
      </form>
      <section aria-label="Paylaşımlar">
        <p className="mb-4 text-muted">{total} paylaşım</p>
        <ul className="grid items-start gap-6 md:grid-cols-2">{posts.map((p) => <MediaCard key={p.id} post={p} />)}</ul>
        <Pagination path={`/etkinlikler/${eventId}/medya`} query={{ album: albumId, ilk: read.text("ilk"), son: read.text("son"), durum: status }} page={page} pageCount={pageCount} />
      </section>
      {manages && (
        <section className="grid max-w-2xl gap-4" aria-labelledby="albumler">
          <h2 id="albumler" className="text-xl font-semibold">Albümler</h2>
          {[...albums, null].map((a) => (
            <details key={a?.id ?? "yeni"} className="panel">
              <summary className="min-h-11 cursor-pointer py-2 font-medium">{a ? `${a.title} (${MEDIA_VISIBILITY_LABELS[a.visibility].toLocaleLowerCase("tr")})` : "Albüm ekle"}</summary>
              <ActionForm action={saveAlbumAction} clearOnSuccess={!a} className="mt-3 grid gap-4">
                <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="albumId" value={a?.id ?? ""} />
                <Field label="Albüm adı" name="title" defaultValue={a?.title} required maxLength={100} />
                <Field label="Açıklama" name="description" defaultValue={a?.description ?? ""} maxLength={500} />
                <SelectField label="Kim görsün" name="visibility" placeholder={null} defaultValue={a?.visibility ?? "event_members"} options={visibilities} hint="Albüm kapalıysa içindeki paylaşımlar da kapalı kalır." />
                <SubmitButton>Albümü kaydet</SubmitButton>
              </ActionForm>
            </details>
          ))}
        </section>
      )}
    </div>
  );
}
