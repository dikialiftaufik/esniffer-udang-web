"use client";

import { useI18n } from "../../../../client/i18n/I18nProvider";
import { Icon } from "../../../../components/shell/dashboard/icons";
import DateRangePicker from "../../../../components/ui/DateRangePicker";
import { BUTTON_ACTION, BUTTON_ON_TONE, CONTROL_ICON } from "../../../../components/ui/controls";

export interface HistoryBarProps {
  /** Jendela riwayat yang tampil (epoch ms). */
  fromMs: number;
  toMs: number;
  /** Jam server; rentang di masa depan ditolak. */
  nowMs: number;
  /** Rentang dari pemilih tanggal + jam. */
  onApplyRange: (fromMs: number, toMs: number) => void;
  /** Sebelumnya (−1) / Berikutnya (+1), tepat sepanjang jendela. */
  onShift: (direction: -1 | 1) => void;
  /** Berikutnya hanya bila jendela barunya tidak di masa depan. */
  canGoNext: boolean;
  onLive: () => void;
}

/** Bar mode riwayat: pemilih rentang tanggal + jam (WIB), geser satu jendela, kembali ke live. */
export default function HistoryBar({
  fromMs,
  toMs,
  nowMs,
  onApplyRange,
  onShift,
  canGoNext,
  onLive,
}: HistoryBarProps) {
  const { t } = useI18n();

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-[var(--infobd)] bg-[var(--infobg)] p-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-6 sm:gap-y-2 sm:py-2 text-sm font-medium text-[var(--infotx)]">
      <p role="status" className="m-0 flex items-start gap-2 sm:items-center">
        <Icon name="info" size={CONTROL_ICON} className="shrink-0" />
        <span>{t("history.message")}</span>
      </p>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
        <div className="col-span-2 sm:col-span-1">
          <DateRangePicker fromMs={fromMs} toMs={toMs} nowMs={nowMs} onApply={onApplyRange} />
        </div>
        <button type="button" onClick={() => onShift(-1)} title={t("history.previousHint")} className={`${BUTTON_ON_TONE} w-full sm:w-auto`}>
          <Icon name="chevronLeft" size={CONTROL_ICON} />
          {t("history.previous")}
        </button>
        <button
          type="button"
          onClick={() => onShift(1)}
          disabled={!canGoNext}
          title={t("history.nextHint")}
          className={`${BUTTON_ON_TONE} w-full sm:w-auto`}
        >
          {t("history.next")}
          <Icon name="chevronRight" size={CONTROL_ICON} />
        </button>
        <button
          type="button"
          onClick={onLive}
          className={`${BUTTON_ACTION} col-span-2 w-full sm:w-auto`}
        >
          {t("history.backToLive")}
        </button>
      </div>
    </div>
  );
}
