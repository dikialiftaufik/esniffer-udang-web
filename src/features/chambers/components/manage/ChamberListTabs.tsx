"use client";

import { useI18n } from "../../../../client/i18n/I18nProvider";
import { formatNumber } from "../../../../client/i18n/format";
import { ActivePill } from "../../../../components/ui/MotionPrimitives";
import {
  CHAMBER_LIST_STATUSES,
  type ChamberListStatus,
} from "../../client/chamber-management";

export interface ChamberListTabsProps {
  status: ChamberListStatus;
  counts: Record<ChamberListStatus, number> | null;
  onChange: (status: ChamberListStatus) => void;
}

/**
 * Tab penyaring status ruang deteksi (`Semua`, `Terhubung`, `Terputus`)
 * dengan garis bawah geser halus (Framer Motion `layoutId`).
 */
export default function ChamberListTabs({
  status,
  counts,
  onChange,
}: ChamberListTabsProps) {
  const { t, locale } = useI18n();

  return (
    <div
      role="group"
      aria-label={t("chambers.filterLabel")}
      className="flex flex-wrap gap-2 border-b border-[var(--bd)]"
    >
      {CHAMBER_LIST_STATUSES.map((value) => {
        const active = status === value;
        return (
          <button
            key={value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(value)}
            className="relative -mb-px inline-flex h-10 cursor-pointer items-center gap-2 whitespace-nowrap px-4 text-sm font-semibold leading-5 text-[var(--mu)] transition-colors hover:bg-[var(--hov)] aria-pressed:text-[var(--navontx)]"
          >
            <span>{t(`chambers.tab.${value}`)}</span>
            <span className="v2-mono rounded-lg bg-[var(--st)] px-2 py-0.5 text-xs font-semibold leading-4 text-[var(--tx)]">
              {counts ? formatNumber(locale, counts[value], 0) : "—"}
            </span>
            {active && (
              <ActivePill
                layoutId="chambers-status-underline"
                className="absolute inset-x-0 bottom-0 h-0.5 bg-[var(--navontx)]"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
