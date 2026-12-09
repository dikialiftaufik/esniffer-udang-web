"use client";

import { useI18n } from "../../../../client/i18n/I18nProvider";
import { formatLongDay, formatNumber } from "../../../../client/i18n/format";
import { formatWibTime } from "../../../../shared/time/datetime.ts";
import { CARD_ORDER, SENSOR_CARDS } from "../../client/sensor-cards";
import type { ChartRow, SeriesKey } from "../../client/series";

interface SensorTooltipProps {
  sensor: SeriesKey;
  /** Diisi Recharts. */
  active?: boolean;
  payload?: readonly { payload?: unknown }[];
}

/**
 * Tooltip grafik: hari dan tanggal (bulan lengkap), jam WIB, nilai sensor
 * terpilih, lalu kelima sensor pada waktu itu ("—" bila tidak ada nilai).
 */
export default function SensorTooltip({ sensor, active, payload }: SensorTooltipProps) {
  const { t, locale } = useI18n();
  const row = payload?.[0]?.payload as ChartRow | undefined;
  if (!active || !row || !Number.isFinite(row.ts)) return null;
  const nameOf = (key: SeriesKey) => {
    const name = SENSOR_CARDS[key].name;
    return typeof name === "string" ? name : t(name.key);
  };
  const valueOf = (key: SeriesKey) => {
    const meta = SENSOR_CARDS[key];
    const value = row[key];
    return value === null ? "—" : `${formatNumber(locale, value, meta.decimals)} ${meta.unit}`;
  };

  return (
    <div className="box-border w-[280px] rounded-[10px] bg-[var(--tipbg)] px-3.5 py-3 shadow-[0_12px_28px_var(--shadow)]">
      <span className="block text-[13px] font-semibold text-[var(--tiptx)]">
        {formatLongDay(locale, row.ts)}
      </span>
      <span className="v2-mono mt-px block text-[13px] text-[var(--tipmu)]">
        {formatWibTime(new Date(row.ts), { fraction: true })}
      </span>
      <b className="mt-1.5 block text-xl font-bold text-[var(--tiptx)]">
        {nameOf(sensor)} · {valueOf(sensor)}
      </b>
      <div className="mt-2 flex flex-col gap-1 border-t border-[var(--tipmu)] pt-2">
        {CARD_ORDER.map((key) => (
          <span
            key={key}
            className={`${SENSOR_CARDS[key].colorClass} flex items-center gap-2 text-[13px] ${
              key === sensor ? "font-bold text-[var(--tiptx)]" : "text-[var(--tipmu)]"
            }`}
          >
            <i aria-hidden="true" className="inline-block h-[9px] w-[9px] flex-none rounded-full bg-[var(--c)]" />
            <span>{nameOf(key)}</span>
            <b className="ml-auto font-semibold text-[var(--tiptx)]">{valueOf(key)}</b>
          </span>
        ))}
      </div>
    </div>
  );
}
