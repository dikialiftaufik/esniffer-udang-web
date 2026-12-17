"use client";

import { useI18n } from "../../../../client/i18n/I18nProvider";
import { formatLongDay, formatNumber } from "../../../../client/i18n/format";
import { formatWibTime } from "../../../../shared/time/datetime.ts";
import { SENSOR_CARDS } from "../../client/sensor-cards";
import type { SensorPoint } from "../../client/sensor-series";
import type { SeriesKey } from "../../client/series";

interface SensorTooltipProps {
  sensor: SeriesKey;
  /** Diisi Recharts. */
  active?: boolean;
  payload?: readonly { payload?: unknown }[];
}

/**
 * Tooltip grafik, sengaja ringkas agar tidak menutupi garis: hari-tanggal, jam
 * WIB, dan nilai sensor terpilih. Kelima sensor ada di `ChartReadout` di bawah
 * grafik.
 */
export default function SensorTooltip({ sensor, active, payload }: SensorTooltipProps) {
  const { t, locale } = useI18n();
  const point = payload?.[0]?.payload as (Partial<SensorPoint> & { ts: number; low?: number; high?: number }) | undefined;
  if (!active || !point || !Number.isFinite(point.ts)) return null;
  const isRange = point.low !== undefined && point.high !== undefined;
  if (!isRange && (point.value === null || point.value === undefined)) return null;
  const meta = SENSOR_CARDS[sensor];
  const name = typeof meta.name === "string" ? meta.name : t(meta.name.key);
  const fmt = (value: number) => `${formatNumber(locale, value, meta.decimals)} ${meta.unit}`;
  const line = isRange
    ? `${name} · ${t("chart.rangeValue", { low: fmt(point.low as number), high: fmt(point.high as number) })}`
    : `${name} · ${fmt(point.value as number)}`;

  return (
    <div className="box-border w-fit max-w-[calc(100cqw-16px)] rounded-lg bg-[var(--tipbg)] px-3 py-2 shadow-[0_8px_24px_var(--shadow)]">
      <span className="block text-xs font-semibold leading-4 text-[var(--tiptx)]">
        {formatLongDay(locale, point.ts)}
      </span>
      <span className="v2-mono block text-xs leading-4 text-[var(--tipmu)]">
        {formatWibTime(new Date(point.ts), { fraction: true })}
      </span>
      <b className="mt-1 block whitespace-nowrap text-sm font-bold leading-5 text-[var(--tiptx)]">
        {line}
      </b>
    </div>
  );
}
