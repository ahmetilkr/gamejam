"use client";

import { startTransition } from "react";
import { idleState, type ActionState } from "@/lib/action-state";
import type { Season } from "@/modules/events/home-page";
import { ActionForm, SubmitButton } from "../form";
import menu from "./menu.module.css";
import seasons from "./seasons.module.css";
import { useSelection } from "./use-selection";

type Action = (previous: ActionState, formData: FormData) => Promise<ActionState>;
export type InboxItem = { id: string; title: string; body: string; date: string; isUnread: boolean; hasLink: boolean; season: Season; eventName?: string };

/** Solda bildirimler, sağda seçilen bildirim. Seçilen okunmuş sayılır; açılışta duran ilki, düğmesine basılana kadar yeni kalır. */
export function Inbox({ items, openAction, readAction }: { items: InboxItem[]; openAction: Action; readAction: Action }) {
  const { selected, select, detail } = useSelection(items);
  const { id, title, body, date, isUnread, hasLink, season } = selected;
  function choose(item: InboxItem) {
    select(item.id);
    if (!item.isUnread) return;
    const data = new FormData();
    data.set("notificationId", item.id);
    startTransition(async () => { await readAction(idleState, data); });
  }
  return (
    <div className={menu.menu}>
      <ul className={menu.list}>
        {items.map((item) => (
          <li key={item.id}>
            <button type="button" aria-pressed={item === selected} data-unread={item.isUnread || undefined} onClick={() => choose(item)}>
              <strong>{item.title}</strong>
              {item.eventName && <span>{item.eventName}</span>}
              <small>{item.date}{item.isUnread && <span className="sr-only">, yeni</span>}</small>
            </button>
          </li>
        ))}
      </ul>
      <div ref={detail} className={`${menu.detail} ${menu.message} ${seasons.season}`} data-season={season}>
        <div className={menu.stay} data-season={season} aria-live="polite">
          <div className={seasons.picture} data-testid="bildirim-resmi" aria-hidden />
          <div className={menu.text}>
            <h2>{title}</h2>
            <p className={menu.lead}>{body}</p>
            <p>{date}</p>
            {(hasLink || isUnread) && (
              <ActionForm key={id} action={openAction}>
                <input type="hidden" name="notificationId" value={id} />
                <SubmitButton label={`${title}: ${hasLink ? "aç" : "okundu say"}`}>{hasLink ? "Aç" : "Okundu say"}</SubmitButton>
              </ActionForm>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
