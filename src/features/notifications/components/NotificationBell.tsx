"use client";

import { useI18n } from "../../../client/i18n/I18nProvider";
import { useEffect, useRef, useState } from "react";
import { formatWibDateTime } from "../../../shared/time/datetime.ts";
import { useNotifications } from "../hooks/useNotifications";

// Symmetrical bell icon (Lucide-style) - 24x24 viewBox, centered
const BellIcon = ({ className = "" }: { className?: string }) => (
  <svg
    className={`w-5 h-5 ${className}`}
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"
    />
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M13.73 21a2 2 0 0 1-3.46 0"
    />
  </svg>
);

export default function NotificationBell() {
  const { t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const {
    isSignedIn,
    unreadCount,
    items: notifications,
    hasMore,
    isLoading: loading,
    loadMore,
    markRead,
    markAllRead,
    audioEnabled,
    setAudioEnabled,
    alert: modalNotification,
    dismissAlert,
  } = useNotifications(isOpen);
  const bellRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click / Escape
  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        if (bellRef.current && !bellRef.current.contains(e.target as Node)) {
          setIsOpen(false);
        }
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
        bellRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen]);

  // Helper: format date for display
  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return formatWibDateTime(d);
  };

  if (!isSignedIn) return null;

  return (
    <>
      {/* Bell button in header */}
      <div className="relative" ref={dropdownRef}>
        <button
          ref={bellRef}
          onClick={() => setIsOpen((v) => !v)}
          aria-expanded={isOpen}
          aria-haspopup="menu"
          aria-label={
            unreadCount > 0
              ? t("detail.bell.unread", { count: unreadCount })
              : t("detail.bell.title")
          }
          className="relative min-h-[44px] min-w-[44px] p-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 flex items-center justify-center"
        >
          <BellIcon className="text-white/90" />
          {unreadCount > 0 && (
            <span
              className="absolute top-1 right-1 min-w-[18px] h-5 rounded-full bg-rose-500 text-[10px] font-mono font-bold text-white flex items-center justify-center px-1.5 animate-pulse"
              aria-hidden="true"
            >
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </button>

        {/* Dropdown */}
        {isOpen && (
          <div
            role="menu"
            aria-label={t("detail.bell.history")}
            className="absolute right-0 top-full mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-white/15 overflow-hidden z-20"
            style={{
              background: "linear-gradient(180deg, #24407f 0%, #16295c 100%)",
              boxShadow: "0 20px 60px -10px rgba(0,0,0,0.7)",
            }}
          >
            <div className="flex items-center justify-between px-3 py-2 border-b border-white/10">
              <h3 className="text-sm font-mono font-bold text-white">
                {t("detail.bell.title")}
              </h3>
              <button
                onClick={markAllRead}
                disabled={unreadCount === 0 || loading}
                className="text-[11px] font-mono transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 rounded px-1.5"
                style={{
                  color: unreadCount > 0 ? "#6EE7B7" : "#6B7280",
                }}
              >
                {t("detail.bell.markAll")}
              </button>
            </div>

            {notifications.length === 0 && !loading ? (
              <div className="px-3 py-6 text-center text-[12px] font-mono text-white/50">
                {t("detail.bell.empty")}
              </div>
            ) : (
              <>
                <div className="max-h-[320px] overflow-y-auto">
                  {notifications.map((n) => (
                    <button
                      key={n.id}
                      onClick={() => markRead(n.id)}
                      role="menuitem"
                      className={`w-full px-3 py-2.5 text-left border-b border-white/5 hover:bg-white/5 transition-colors ${
                        n.readAt ? "opacity-60" : ""
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <span
                          className={`w-2 h-2 mt-1.5 rounded-full shrink-0 ${
                            n.readAt ? "bg-white/30" : "bg-emerald-400"
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-[12px] font-mono font-medium text-white truncate">
                            {n.message}
                          </p>
                          <p className="text-[10px] font-mono text-white/50 mt-0.5">
                            {formatDate(n.createdAt)}
                          </p>
                          {n.sessionId && (
                            <p className="text-[10px] font-mono text-white/40 truncate">
                              {t("detail.bell.session", { id: n.sessionId })}
                            </p>
                          )}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>

                {hasMore && (
                  <button
                    onClick={loadMore}
                    disabled={loading}
                    className="w-full px-3 py-2 text-center text-[12px] font-mono text-white/70 hover:text-white border-t border-white/10 disabled:opacity-50"
                  >
                    {t(loading ? "detail.bell.loading" : "detail.bell.more")}
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Modal for new notification (warmup_stable) */}
      {modalNotification && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60"
          onClick={() => dismissAlert(false)}
          role="presentation"
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="notify-modal-title"
            aria-describedby="notify-modal-message"
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "linear-gradient(180deg, #24407f 0%, #16295c 100%)",
              boxShadow: "0 20px 60px -10px rgba(0,0,0,0.7)",
            }}
            className="w-full max-w-md rounded-2xl border border-white/15 p-5 space-y-4"
          >
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 shrink-0 rounded-full bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
                <svg
                  className="w-7 h-7 text-emerald-300"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
              </div>
              <div>
                <h3
                  id="notify-modal-title"
                  className="text-base font-mono font-bold text-white"
                >
                  {t("detail.bell.ready")}
                </h3>
                <p
                  id="notify-modal-message"
                  className="text-[12px] font-mono text-white/75"
                >
                  {modalNotification.message}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <label className="flex items-center gap-2 text-[12px] font-mono text-white/80 cursor-pointer">
                <input
                  type="checkbox"
                  checked={audioEnabled}
                  onChange={(e) => setAudioEnabled(e.target.checked)}
                  className="accent-emerald-500 w-4 h-4"
                />
                {t("detail.bell.audio")}
              </label>
            </div>

            <button
              onClick={() => dismissAlert(true)}
              className="w-full py-2.5 rounded-xl bg-emerald-500/25 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-100 text-sm font-mono font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
            >
              {t("detail.close")}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
