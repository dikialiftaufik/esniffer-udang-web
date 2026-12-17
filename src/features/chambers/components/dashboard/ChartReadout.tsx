"use client";

import { useSyncExternalStore } from "react";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { formatLongDay, formatNumber } from "../../../../client/i18n/format";
import { formatWibTime } from "../../../../shared/time/datetime.ts";
import type { HoverStore } from "../../client/chart-hover";
import { CARD_ORDER, SENSOR_CARDS } from "../../client/sensor-cards";
import { nearestRow } from "../../client/sensor-series";
import type { ChartRow, SeriesBuffer, SeriesKey } from "../../client/series";

export interface ChartReadoutProps {
  /** Waktu titik yang diperiksa; dibaca di sini agar grafik tidak dirender ulang tiap gerakan mouse. */
  hover: HoverStore;
  buffer: SeriesBuffer;
  /** Hanya titik di dalam tampilan yang dibaca. */
  fromMs: number;
  toMs: number;
  stepMs: number;
  sensor: SeriesKey;
}

/**
 * Panel baca di bawah grafik: waktu dan kelima sensor pada titik yang
 * diperiksa. Berada di luar plot, jadi tidak pernah menutupi grafik atau
 * terpotong di tepi layar. Tingginya tetap (tanpa layout shift saat kosong).
 */
export default function ChartReadout({ hover, buffer, fromMs, toMs, stepMs, sensor }: ChartReadoutProps) {
  const { t, locale } = useI18n();
  const ts = useSyncExternalStore(hover.subscribe, hover.get, hover.get);
  const row: ChartRow | null =
    ts !== null && ts >= fromMs && ts <= toMs ? nearestRow(buffer, ts, Math.max(2 * stepMs, 1_000)) : null;
  const nameOf = (key: SeriesKey) => {
    const name = SENSOR_CARDS[key].name;
    return typeof name === "string" ? name : t(name.key);
  };
  const valueOf = (key: SeriesKey) => {
    const meta = SENSOR_CARDS[key];
    const value = row?.[key] ?? null;
    return value === null ? "—" : `${formatNumber(locale, value, meta.decimals)} ${meta.unit}`;
  };

  return (
    <div
      role="group"
      aria-label={t("chart.readoutLabel")}
      className="@container flex min-h-[112px] flex-col gap-2 rounded-xl border border-[var(--bd)] bg-[var(--t)] p-4 @min-[480px]:min-h-[96px]"
    >
      <p className="m-0 text-sm leading-5 text-[var(--mu)]" aria-live="polite">
        {row ? (
          <>
            <span className="font-semibold text-[var(--tx)]">{formatLongDay(locale, row.ts)}</span>
            {" · "}
            <span className="v2-mono">{formatWibTime(new Date(row.ts), { fraction: true })}</span>
          </>
        ) : (
          t("chart.readoutHint")
        )}
      </p>
      <ul className="m-0 grid list-none grid-cols-2 gap-x-4 gap-y-2 p-0 @min-[480px]:grid-cols-5">
        {CARD_ORDER.map((key) => (
          <li
            key={key}
            className={`${SENSOR_CARDS[key].colorClass} flex min-w-0 flex-col text-xs leading-4 ${
              key === sensor ? "font-bold text-[var(--tx)]" : "text-[var(--mu)]"
            }`}
          >
            <span className="flex items-center gap-2">
              <i aria-hidden="true" className="inline-block h-2 w-2 flex-none rounded-full bg-[var(--c)]" />
              <span className="truncate">{nameOf(key)}</span>
            </span>
            <b className="text-sm font-semibold leading-5 text-[var(--tx)]">{valueOf(key)}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}
