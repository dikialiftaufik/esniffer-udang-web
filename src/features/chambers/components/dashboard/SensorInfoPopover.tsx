"use client";

import type { RefObject } from "react";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { formatNumber } from "../../../../client/i18n/format";
import { Icon } from "../../../../components/shell/dashboard/icons";
import type { FreshnessStatus } from "../../../../shared/dataset/freshness-reference.ts";
import type { MessageKey } from "../../../../client/i18n/translate.ts";
import type { ReferenceRow, ReferenceSection } from "../../client/sensor-cards";

export interface SensorInfoPopoverProps {
  panelRef: RefObject<HTMLDivElement | null>;
  sensorName: string;
  sections: ReferenceSection[];
  unit: string;
  decimals: number;
  /** Median MQ-137 yang menjadi dasar status; null = tanpa dasar (bukan MQ-137 atau tanpa status). */
  basisValue: number | null;
  /** Baris status yang sedang berlaku (hanya MQ-137). */
  currentStatus: FreshnessStatus | null;
  align: "left" | "right";
  onClose: () => void;
}

const STATUS_NAME: Record<FreshnessStatus, MessageKey> = {
  fresh: "status.fresh",
  edible: "status.edible",
  spoiled: "status.spoiled",
};
const SWATCH: Record<FreshnessStatus, string> = {
  fresh: "bg-[var(--zone-fresh)]",
  edible: "bg-[var(--zone-edible)]",
  spoiled: "bg-[var(--zone-spoiled)]",
};
const STORAGE_NAME = {
  ROOM_TEMP: "context.roomTemp",
  COLD: "context.cold",
} as const satisfies Record<string, MessageKey>;

/** Popover info kartu: rentang status (atau "Belum ada data"), dasar status MQ-137, dan catatan indikasi. */
export default function SensorInfoPopover({
  panelRef,
  sensorName,
  sections,
  unit,
  decimals,
  basisValue,
  currentStatus,
  align,
  onClose,
}: SensorInfoPopoverProps) {
  const { t, locale } = useI18n();
  const title = t("status.rangesFor", { sensor: sensorName });

  const rangeText = (row: ReferenceRow) =>
    row.min === null || row.max === null
      ? t("status.noReference")
      : `${formatNumber(locale, row.min, decimals)}–${formatNumber(locale, row.max, decimals)} ${unit}`;

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label={title}
      className={`absolute top-[calc(100%+8px)] z-40 box-border w-[min(300px,calc(100vw-32px))] cursor-default rounded-[14px] border border-[var(--menubd)] bg-[var(--menu)] px-3 pb-3.5 pt-3 text-left text-[var(--tx)] shadow-[0_12px_28px_var(--shadow)] ${
        align === "right" ? "right-0" : "left-0"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="m-0 text-[15px] font-bold">{title}</h3>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("common.close")}
          title={t("common.close")}
          className="-mr-1 inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[10px] text-[var(--mu)] hover:bg-[var(--hov)] hover:text-[var(--tx)]"
        >
          <Icon name="close" size={18} />
        </button>
      </div>

      {sections.map((section) => (
        <div key={section.storage ?? "all"} className="mt-1">
          {section.storage && (
            <p className="m-0 mb-1 text-xs font-semibold text-[var(--mu)]">
              {t(STORAGE_NAME[section.storage])}
            </p>
          )}
          <ul
            aria-label={t("status.rangesLabel")}
            className="m-0 flex list-none flex-col gap-1 p-0"
          >
            {section.rows.map((row) => {
              const isCurrent = row.status === currentStatus;
              return (
                <li
                  key={row.status}
                  className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg border px-2.5 py-2 text-[13px] leading-[1.3] ${
                    isCurrent
                      ? "border-[var(--tx)] bg-[var(--st)] font-bold text-[var(--tx)]"
                      : "border-[var(--bd)] text-[var(--mu)]"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-3 w-3 flex-none rounded-[3px] ${SWATCH[row.status]}`}
                  />
                  <span>{t(STATUS_NAME[row.status])}</span>
                  <span className="v2-mono ml-auto">{rangeText(row)}</span>
                  {isCurrent && (
                    <span className="basis-full pl-5 text-xs font-semibold">
                      {t("status.current")}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}

      {basisValue !== null && (
        <p className="m-0 mt-2.5 text-[13px] text-[var(--tx)]">
          {t("status.basis", { value: formatNumber(locale, basisValue, 0) })}
        </p>
      )}
      <p className="m-0 mt-2.5 text-xs leading-[1.4] text-[var(--mu)]">
        {t("status.disclaimer")}
      </p>
    </div>
  );
}
