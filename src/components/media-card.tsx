import { addCommentAction, deletePostAction, hideCommentAction, moderatePostAction, reportPostAction, toggleLikeAction } from "@/app/(uygulama)/etkinlikler/[eventId]/support-actions";
import { formatDateTime, MEDIA_STATUS_LABELS, MEDIA_VISIBILITY_LABELS } from "@/lib/labels";
import type { MediaPost } from "@/modules/media/media";
import { ActionForm, ConfirmButton, Field, SubmitButton } from "./form";
import { StoredImage } from "./stored-image";

export function MediaItems({ items, fallback, className = "max-h-[32rem] w-full rounded-md object-contain" }: { items: MediaPost["items"]; fallback: string; className?: string }) {
  return items.map((i) => (i.mimeType.startsWith("video/")
    ? <video key={i.fileId} src={`/api/dosyalar/${i.fileId}`} controls preload="metadata" aria-label={i.altText ?? fallback} className={className} />
    : <StoredImage key={i.fileId} fileId={i.fileId} alt={i.altText ?? fallback} sizes="(min-width: 768px) 480px, 100vw" className={className} />));
}

/** Ziyaretçi yalnızca görseli, açıklamayı ve beğeni sayısını görür. */
export function MediaCard({ post }: { post: MediaPost }) {
  const takenAt = post.items[0]?.takenAt;
  const hidden = <input type="hidden" name="postId" value={post.id} />;
  return (
    <li className="panel grid content-start gap-3">
      <MediaItems items={post.items} fallback={post.caption ?? "Etkinlikten bir kare"} />
      {post.caption && <p className="whitespace-pre-line">{post.caption}</p>}
      <p className="text-sm text-muted">{[post.author, post.album, takenAt ? `${formatDateTime(takenAt)} tarihinde çekildi` : `${formatDateTime(post.createdAt)} tarihinde paylaşıldı`].filter(Boolean).join(", ")}</p>
      {post.tags.length > 0 && <p className="text-sm">Etiketlenenler: {post.tags.join(", ")}</p>}
      {(post.isOwn || post.moderates) && <p className="text-sm font-medium">{MEDIA_STATUS_LABELS[post.status]}, {MEDIA_VISIBILITY_LABELS[post.visibility].toLocaleLowerCase("tr")}</p>}
      {post.isMember ? (
        <ActionForm action={toggleLikeAction} className="flex flex-wrap items-center gap-3">
          {hidden}<SubmitButton variant={post.isLiked ? "primary" : "quiet"} label={post.isLiked ? `Beğendin (${post.likes}), geri al` : undefined}>{post.isLiked ? "Beğendin" : "Beğen"} ({post.likes})</SubmitButton>
        </ActionForm>
      ) : post.likes > 0 && <p className="text-sm">{post.likes} beğeni</p>}
      {post.comments.length > 0 && (
        <ul className="grid gap-2 border-t border-rule pt-3" aria-label="Yorumlar">
          {post.comments.map((c) => (
            <li key={c.id} className="flex items-start justify-between gap-3">
              <p className="min-w-0 break-words"><strong>{c.author}</strong> {c.body}</p>
              {c.canHide && <ActionForm action={hideCommentAction}><input type="hidden" name="commentId" value={c.id} /><SubmitButton variant="quiet" label={`${c.author} yorumunu kaldır`}>Kaldır</SubmitButton></ActionForm>}
            </li>
          ))}
        </ul>
      )}
      {post.isMember && (
        <>
          <ActionForm action={addCommentAction} clearOnSuccess className="grid gap-2">{hidden}<Field label="Yorum yaz" name="body" required maxLength={1000} /><SubmitButton variant="quiet">Yorumu gönder</SubmitButton></ActionForm>
          <div className="flex flex-wrap items-start gap-3 border-t border-rule pt-3">
            {post.moderates && post.status !== "approved" && <ActionForm action={moderatePostAction}>{hidden}<input type="hidden" name="decision" value="approved" /><SubmitButton>Yayınla</SubmitButton></ActionForm>}
            {post.moderates && post.status !== "rejected" && <ActionForm action={moderatePostAction}>{hidden}<input type="hidden" name="decision" value="rejected" /><SubmitButton variant="quiet">Yayından kaldır</SubmitButton></ActionForm>}
            {(post.isOwn || post.moderates) && <ActionForm action={deletePostAction}>{hidden}<ConfirmButton question="Paylaşım ve dosyaları silinsin mi?">Sil</ConfirmButton></ActionForm>}
            {!post.isOwn && (
              <details>
                <summary className="min-h-11 cursor-pointer py-2">Uygunsuz içerik bildir</summary>
                <ActionForm action={reportPostAction} clearOnSuccess>{hidden}<Field label="Neden uygunsuz" name="reason" required minLength={3} maxLength={500} /><SubmitButton variant="quiet">Bildir</SubmitButton></ActionForm>
              </details>
            )}
          </div>
        </>
      )}
    </li>
  );
}
