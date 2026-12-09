"use client";

import { useId, useState } from "react";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import type { MessageKey } from "../../../../client/i18n/translate";
import { Icon } from "../../../../components/shell/dashboard/icons";
import { wibDateTimeLocal } from "../../../../shared/time/datetime.ts";
import { canGoNext, parseStart } from "../../client/history-nav";

export interface HistoryBarProps {
  /** Awal jendela riwayat (epoch ms). */
  startMs: number;
  rangeMs: number;
  /** Jam server; awal di masa depan ditolak. */
  nowMs: number;
  onStart: (startMs: number) => void;
  /** Sebelumnya (−1) / Berikutnya (+1), tepat satu rentang. */
  onShift: (direction: -1 | 1) => void;
  onLive: () => void;
}

const BUTTON =
  "inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[10px] border border-current bg-transparent px-3.5 text-sm font-semibold text-inherit hover:bg-[var(--hov)] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent";

/** Bar mode riwayat: "Mulai dari (WIB)", geser satu rentang, kembali ke live. */
export default function HistoryBar({ startMs, rangeMs, nowMs, onStart, onShift, onLive }: HistoryBarProps) {
  const { t } = useI18n();
  const inputId = useId();
  const errorId = useId();
  const [draft, setDraft] = useState(() => wibDateTimeLocal(new Date(startMs)));
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);
  // Awal berubah dari luar (Sebelumnya/Berikutnya, URL): isi input ikut.
  const [shownStart, setShownStart] = useState(startMs);
  if (shownStart !== startMs) {
    setShownStart(startMs);
    setDraft(wibDateTimeLocal(new Date(startMs)));
    setErrorKey(null);
  }

  // Ketikan hanya divalidasi; awal baru diterapkan saat blur atau Enter agar
  // setiap ketikan tidak memuat ulang grafik, kartu, dan tabel.
  const check = (value: string, commit: boolean) => {
    const result = parseStart(value, nowMs);
    if ("startMs" in result) {
      setErrorKey(null);
      if (commit && result.startMs !== startMs) onStart(result.startMs);
    } else if (commit || result.errorKey === "history.startError") {
      setErrorKey(result.errorKey);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 rounded-xl border border-[var(--wbd)] bg-[var(--wbg)] px-4 py-3 text-sm font-medium text-[var(--wtx)]">
      <p role="status" className="m-0 flex items-center gap-2.5">
        <Icon name="info" size={20} className="shrink-0" />
        <span>{t("history.message")}</span>
      </p>
      <div className="flex flex-wrap items-center gap-2.5">
        <label htmlFor={inputId} className="text-[13px] font-semibold">
          {t("history.startFrom")}
        </label>
        <input
          id={inputId}
          type="datetime-local"
          value={draft}
          max={wibDateTimeLocal(new Date(nowMs))}
          aria-invalid={errorKey !== null}
          aria-describedby={errorKey ? errorId : undefined}
          onChange={(e) => {
            setDraft(e.target.value);
            check(e.target.value, false);
          }}
          onBlur={(e) => check(e.target.value, true)}
          onKeyDown={(e) => {
            if (e.key === "Enter") check(e.currentTarget.value, true);
          }}
          className="v2-mono box-border min-h-11 rounded-[10px] border border-current bg-[var(--inp)] px-3 text-sm font-medium text-[var(--tx)] aria-invalid:border-[var(--danger)] aria-invalid:outline aria-invalid:outline-2 aria-invalid:outline-[var(--danger)]"
        />
        <button type="button" onClick={() => onShift(-1)} title={t("history.previousHint")} className={BUTTON}>
          <Icon name="chevronLeft" size={18} />
          {t("history.previous")}
        </button>
        <button
          type="button"
          onClick={() => onShift(1)}
          disabled={!canGoNext(startMs, rangeMs, nowMs)}
          title={t("history.nextHint")}
          className={BUTTON}
        >
          {t("history.next")}
          <Icon name="chevronRight" size={18} />
        </button>
        <button
          type="button"
          onClick={onLive}
          className="inline-flex min-h-11 cursor-pointer items-center rounded-[10px] border border-[var(--navontx)] bg-[var(--navon)] px-3.5 text-sm font-semibold text-[var(--navontx)] hover:bg-[var(--hov)]"
        >
          {t("history.backToLive")}
        </button>
      </div>
      {errorKey && (
        <p id={errorId} role="alert" className="m-0 basis-full text-sm font-semibold text-[var(--danger)]">
          {t(errorKey)}
        </p>
      )}
    </div>
  );
}
