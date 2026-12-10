"use client";

import { useEffect, useRef, useState } from "react";
import { formatDateTime } from "../../../client/i18n/format";
import { useI18n } from "../../../client/i18n/I18nProvider";
import { useNotifications } from "../../../features/notifications/hooks/useNotifications";
import { Icon } from "./icons";
import { closeButton, iconButton, panel, panelSheet } from "./styles";
import { useMenu } from "./useMenu";

type Tab = "all" | "unread";

const tabClass =
  "inline-flex min-h-11 cursor-pointer items-center gap-2 border-b-[3px] border-transparent px-2.5 text-sm font-semibold text-[var(--mu)] hover:text-[var(--tx)] aria-selected:border-[var(--navontx)] aria-selected:text-[var(--navontx)]";
const footerButton =
  "flex min-h-11 w-full cursor-pointer items-center justify-center rounded-[10px] text-sm font-semibold text-[var(--navontx)] hover:bg-[var(--hov)] disabled:cursor-not-allowed disabled:opacity-60";

/**
 * Lonceng navbar v2 dan panel notifikasinya. Data, polling, tandai baca, dan
 * audio berasal dari `useNotifications` (sama dengan lonceng lama).
 * Isi pesan berasal dari database dan tetap berbahasa Indonesia (P13).
 */
export default function NotificationPanel() {
  const { locale, t } = useI18n();
  const { isOpen, toggle, close, rootRef, triggerRef } =
    useMenu({ closeOnTab: false, focusFirst: false });
  const n = useNotifications(isOpen);
  const [tab, setTab] = useState<Tab>("all");
  const closeRef = useRef<HTMLButtonElement>(null);

  // Panel adalah dialog non-modal: fokus pindah ke tombol tutupnya.
  useEffect(() => {
    if (isOpen) closeRef.current?.focus();
  }, [isOpen]);

  if (!n.isSignedIn) return null;

  const unreadLabel =
    n.unreadCount > 0
      ? t("notif.unreadCount", { count: n.unreadCount })
      : t("notif.allRead");
  const shown = tab === "unread" ? n.items.filter((i) => !i.readAt) : n.items;

  return (
    <div className="relative" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label={`${t("notif.title")}: ${unreadLabel}`}
        className={iconButton}
      >
        <Icon name="bell" />
        {n.unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-[3px] top-[5px] box-border inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--badge)] px-1 text-[11px] font-bold leading-none text-[var(--badgetx)]"
          >
            {n.unreadCount > 9 ? "9+" : n.unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label={t("notif.title")}
          className={`${panel} ${panelSheet} right-0 flex w-[400px] flex-col overflow-hidden`}
        >
          <div className="pb-1.5 pl-4 pr-3 pt-2.5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="m-0 text-[17px] font-bold">{t("notif.title")}</h3>
              <button
                ref={closeRef}
                type="button"
                onClick={() => close(true)}
                aria-label={t("common.close")}
                title={t("common.close")}
                className={closeButton}
              >
                <Icon name="close" />
              </button>
            </div>
            <div className="-mt-1.5 flex items-center justify-between gap-3">
              <p className="m-0 text-[13px] text-[var(--mu)]" aria-live="polite">
                {unreadLabel}
              </p>
              <button
                type="button"
                onClick={() => void n.markAllRead()}
                disabled={n.unreadCount === 0}
                className="-mr-1.5 inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[10px] px-2.5 text-[13px] font-semibold text-[var(--navontx)] hover:bg-[var(--hov)] disabled:cursor-not-allowed disabled:bg-transparent disabled:text-[var(--mu)] disabled:opacity-65"
              >
                <Icon name="checkAll" size={16} />
                <span>{t("notif.markAll")}</span>
              </button>
            </div>
          </div>

          <div role="tablist" className="flex gap-1 border-b border-[var(--bd)] px-3">
            {(["all", "unread"] as const).map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className={tabClass}
              >
                {t(key === "all" ? "notif.all" : "notif.unread")}
              </button>
            ))}
          </div>

          <div role="tabpanel" className="max-h-[min(400px,calc(100dvh-240px))] overflow-auto">
            {shown.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => void n.markRead(item.id)}
                className={`relative box-border flex w-full cursor-pointer items-start gap-3 border-b border-[var(--bd)] px-4 py-3 text-left text-[var(--tx)] hover:bg-[var(--hov)] ${item.readAt ? "" : "bg-[var(--unr)]"}`}
              >
                <span
                  className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] ${item.kind === "warmup_stable" ? "bg-[var(--onbg)] text-[var(--ontx)]" : "bg-[var(--navon)] text-[var(--navontx)]"}`}
                >
                  <Icon name={item.kind === "warmup_stable" ? "check" : "info"} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <b className={`text-sm ${item.readAt ? "font-semibold" : "font-bold"}`}>
                    {item.message}
                  </b>
                  {item.sessionId && (
                    <span className="truncate text-[13px] text-[var(--mu)]">
                      {t("notif.session", { session: item.sessionId })}
                    </span>
                  )}
                  <i className="mt-0.5 text-xs not-italic text-[var(--mu)]">
                    {t("notif.time", {
                      time: formatDateTime(locale, Date.parse(item.createdAt)),
                    })}
                  </i>
                </span>
                {!item.readAt && (
                  <>
                    <span aria-hidden="true" className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--navontx)]" />
                    <span className="sr-only">{t("notif.unreadShort")}</span>
                  </>
                )}
              </button>
            ))}

            {n.isLoading && shown.length === 0 && (
              <p role="status" className="px-4 py-8 text-center text-sm text-[var(--mu)]">
                {t("notif.loading")}
              </p>
            )}
            {n.hasError && !n.isLoading && (
              <div role="alert" className="flex flex-col items-center gap-1 px-4 py-6 text-center text-sm text-[var(--mu)]">
                <span>{t("notif.error")}</span>
                <button type="button" onClick={n.reload} className={footerButton}>
                  {t("nav.retry")}
                </button>
              </div>
            )}
            {!n.isLoading && !n.hasError && shown.length === 0 && (
              <div className="flex flex-col items-center gap-1 px-4 py-8 text-center">
                <span className="mb-1 text-[var(--mu)]">
                  <Icon name="bell" size={28} />
                </span>
                <b className="text-[15px]">
                  {t(tab === "unread" ? "notif.emptyUnreadTitle" : "notif.emptyTitle")}
                </b>
                <span className="text-[13px] text-[var(--mu)]">{t("notif.emptyDescription")}</span>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-1 border-t border-[var(--bd)] p-1.5">
            {n.hasMore && (
              <button
                type="button"
                onClick={n.loadMore}
                disabled={n.isLoading}
                className={footerButton}
              >
                {n.isLoading ? t("notif.loading") : t("notif.loadMore")}
              </button>
            )}
            <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-[10px] px-2.5 text-sm font-medium hover:bg-[var(--hov)]">
              <span>{t("notif.audio")}</span>
              <input
                type="checkbox"
                role="switch"
                checked={n.audioEnabled}
                onChange={(e) => n.setAudioEnabled(e.target.checked)}
                className="peer sr-only"
              />
              <span
                aria-hidden="true"
                className="relative h-6 w-10 shrink-0 rounded-full border border-[var(--bd)] bg-[var(--st)] transition-colors peer-checked:border-[var(--navontx)] peer-checked:bg-[var(--navontx)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--navontx)] after:absolute after:left-0.5 after:top-0.5 after:h-[18px] after:w-[18px] after:rounded-full after:bg-[var(--nav)] after:transition-transform peer-checked:after:translate-x-4"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
