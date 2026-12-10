"use client";

import { useI18n } from "../../../client/i18n/I18nProvider";
import { Icon } from "../../../components/shell/dashboard/icons";
import type { ChartNotice } from "../client/chart-notice";

const BOX =
  "flex h-full flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-[var(--bd)] p-4 text-center text-sm";
const BUTTON =
  "inline-flex min-h-11 cursor-pointer items-center rounded-[10px] border border-[var(--ctl)] bg-[var(--nav)] px-3.5 text-sm font-semibold text-[var(--tx)] hover:bg-[var(--hov)]";

/** Spinner saat muat penuh pertama (belum ada baris sama sekali). */
export function ChartLoading() {
  const { t } = useI18n();
  return (
    <div role="status" className={`${BOX} text-[var(--mu)]`}>
      <svg
        aria-hidden="true"
        className="h-6 w-6 text-[var(--navontx)] motion-safe:animate-spin"
        fill="none"
        viewBox="0 0 24 24"
      >
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
      </svg>
      <span>{t("chart.loading")}</span>
    </div>
  );
}

/** Muat penuh gagal dan belum ada baris: jelaskan dan tawarkan coba lagi. */
export function ChartFetchError({ onRetry }: { onRetry: () => void }) {
  const { t } = useI18n();
  return (
    <div role="alert" className={`${BOX} text-[var(--danger)]`}>
      <Icon name="alert" size={28} />
      <span className="font-semibold">{t("chart.error")}</span>
      <button type="button" onClick={onRetry} className={BUTTON}>
        {t("nav.retry")}
      </button>
    </div>
  );
}

/** Jendela tanpa nilai: jelaskan sebabnya (`chartNotice`) dan tawarkan aksi lanjutan. */
export function ChartNoticeView({
  notice,
  onPinLast,
  onUnpin,
}: {
  notice: ChartNotice;
  onPinLast: () => void;
  onUnpin: () => void;
}) {
  const { t } = useI18n();
  return (
    <div role="status" className={`${BOX} text-[var(--mu)]`}>
      <Icon name="info" size={28} />
      <span className="max-w-[60ch]">{t(notice.key, notice.params)}</span>
      {notice.action !== null && (
        <button
          type="button"
          onClick={notice.action === "pin-last" ? onPinLast : onUnpin}
          className={BUTTON}
        >
          {notice.action === "pin-last" ? t("notice.pinLast") : t("history.backToLive")}
        </button>
      )}
    </div>
  );
}
