/**
 * Lima tile statistik panel grafik dari ringkasan rentang halaman (sama dengan
 * kartu): Terakhir, Terendah, Tertinggi, Rata-rata, Perubahan. Murni tanpa
 * React. Angka Terendah/Tertinggi sama persis dengan label Min/Maks di grafik
 * karena keduanya membaca `metric.min`/`metric.max` yang sama.
 */

import { formatClock, formatDay, formatNumber } from "../../../client/i18n/format.ts";
import type { Locale, MessageKey } from "../../../client/i18n/translate.ts";
import { percentChange, type MetricSummary, type Point } from "../../../shared/telemetry/summary.ts";
import type { TextRef } from "./panel-view.ts";

export interface TileView {
  labelKey: MessageKey;
  /** Nilai + satuan, atau "—" bila tidak ada data. */
  value: string;
  /** Baris kecil di bawah nilai; null = tidak ada (tanpa data). */
  sub: TextRef | null;
}

interface StatTilesInput {
  /** Ringkasan sensor terpilih; null = belum termuat. */
  metric: MetricSummary | null;
  decimals: number;
  unit: string;
  locale: Locale;
  /** Jam ditulis bersama hari dan tanggal ("Kamis, 7 Okt 2026 13:14:30"). */
  withDate: boolean;
}

/** "+12,3%", "−3,2%", "0,0%"; null → "—". Minus memakai tanda minus (−). */
export function formatPercent(locale: Locale, percent: number | null): string {
  if (percent === null || !Number.isFinite(percent)) return "—";
  const text = formatNumber(locale, Math.abs(percent), 1);
  if (Number(Math.abs(percent).toFixed(1)) === 0) return `${formatNumber(locale, 0, 1)}%`;
  return `${percent > 0 ? "+" : "−"}${text}%`;
}

export function statTiles({ metric, decimals, unit, locale, withDate }: StatTilesInput): TileView[] {
  const value = (n: number | null | undefined) =>
    n === null || n === undefined || !Number.isFinite(n)
      ? "—"
      : `${formatNumber(locale, n, decimals)} ${unit}`;
  const timeOf = (point: Point | null | undefined): TextRef | null => {
    const ms = point ? Date.parse(point.at) : Number.NaN;
    if (!Number.isFinite(ms)) return null;
    const time = withDate ? `${formatDay(locale, ms)} ${formatClock(ms)}` : formatClock(ms);
    return { key: "stats.atTime", params: { time } };
  };
  const count = metric?.count ?? 0;
  return [
    { labelKey: "stats.latest", value: value(metric?.last?.value), sub: timeOf(metric?.last) },
    { labelKey: "stats.lowest", value: value(metric?.min?.value), sub: timeOf(metric?.min) },
    { labelKey: "stats.highest", value: value(metric?.max?.value), sub: timeOf(metric?.max) },
    {
      labelKey: "stats.average",
      value: value(metric?.avg),
      sub: count > 0 ? { key: "stats.fromPoints", params: { count: formatNumber(locale, count, 0) } } : null,
    },
    {
      labelKey: "stats.change",
      value: formatPercent(locale, metric ? percentChange(metric) : null),
      sub: { key: "stats.versusStart", params: {} },
    },
  ];
}
