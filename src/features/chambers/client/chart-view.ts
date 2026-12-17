/**
 * Sumbu dan teks grafik satu sensor: domain/tick Y, tick X dua baris (jam +
 * tanggal), judul sumbu, dan jumlah titik. Murni tanpa React.
 */

import { formatNumber, formatShortDate } from "../../../client/i18n/format.ts";
import type { Locale, MessageKey } from "../../../client/i18n/translate.ts";
import { toWibParts } from "../../../shared/time/datetime.ts";
import { formatSampleInterval } from "./cadence.ts";
import { axisTicks, formatAxisTick } from "./chart-axis.ts";
import { axisStepMs } from "./ranges.ts";
import type { ChartRow, SeriesBuffer, SeriesKey } from "./series.ts";
import { STEP_MS } from "./series.ts";
import type { TextRef } from "./panel-view.ts";

const DAY = 86_400_000;

/** Langkah "bagus" terkecil (1, 2, 2,5, 5 × 10ⁿ) yang ≥ `raw`. */
function niceStep(raw: number): number {
  const power = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * power >= raw) return m * power;
  return 10 * power;
}

function decimalsOf(step: number): number {
  let decimals = Math.max(0, -Math.floor(Math.log10(step)));
  while (decimals < 6 && Math.abs(Math.round(step * 10 ** decimals) - step * 10 ** decimals) > 1e-9)
    decimals += 1;
  return decimals;
}

/**
 * Rentang Y minimum per sensor (satuan sensor). Derau kecil (mis. 98–107 ADC)
 * tampak datar, jadi stabil terbaca; lonjakan nyata yang lebih besar tetap
 * melebarkan sumbu (nilai awal, disetel dari data nyata).
 */
export const MIN_Y_SPAN: Record<SeriesKey, number> = {
  mq137: 50,
  mq136: 50,
  mq4: 50,
  temp: 4,
  hum: 10,
};

/** Batas fisik sumbu Y: kelembapan relatif 0–100 %. */
export const Y_CLAMP: Partial<Record<SeriesKey, readonly [number, number]>> = {
  hum: [0, 100],
};

export interface YAxis {
  domain: [number, number];
  ticks: number[];
  /** Desimal label tick, dari besar langkah. */
  decimals: number;
}

/**
 * Domain Y dari semua nilai yang harus tampak: ekstrem data grafik dan
 * min/maks mentah ringkasan (label Min/Maks). Dibulatkan ke langkah "bagus",
 * lalu diberi satu langkah tambahan bila titik ekstrem terlalu dekat tepi
 * (< 10 %) agar label di atas maks dan di bawah min tidak terpotong. Nilai yang
 * semuanya ≥ 0 (ADC) tidak memberi domain negatif. Tanpa nilai → null.
 */
export function yAxis(
  values: readonly number[],
  opts: { minSpan?: number; clamp?: readonly [number, number] } = {},
): YAxis | null {
  const finite = values.filter((v) => Number.isFinite(v));
  if (finite.length === 0) return null;
  let lo = Math.min(...finite);
  let hi = Math.max(...finite);
  if (lo === hi) {
    const pad = Math.max(Math.abs(lo) * 0.05, 1);
    lo -= pad;
    hi += pad;
  }
  const nonNegative = Math.min(...finite) >= 0;
  const [clampLo, clampHi] = opts.clamp ?? [nonNegative ? 0 : -Infinity, Infinity];
  // Rentang minimum: derau kecil tampak datar. Data dipusatkan; bila menabrak
  // batas, rentang digeser (bukan dipersempit) supaya tetap selebar minimum.
  const minSpan = opts.minSpan ?? 0;
  if (hi - lo < minSpan) {
    const mid = (lo + hi) / 2;
    lo = mid - minSpan / 2;
    hi = mid + minSpan / 2;
    if (lo < clampLo) {
      hi += clampLo - lo;
      lo = clampLo;
    }
    if (hi > clampHi) {
      lo -= hi - clampHi;
      hi = clampHi;
    }
    lo = Math.max(lo, clampLo);
  }
  const step = niceStep((hi - lo) / 4);
  let top = Math.ceil(hi / step) * step;
  let bottom = Math.floor(lo / step) * step;
  if (nonNegative) bottom = Math.max(0, bottom);
  if ((Math.max(...finite) - bottom) / (top - bottom) > 0.9) top += step;
  if ((Math.min(...finite) - bottom) / (top - bottom) < 0.1)
    bottom = nonNegative ? Math.max(0, bottom - step) : bottom - step;
  top = Math.min(top, clampHi);
  bottom = Math.max(bottom, clampLo);
  const decimals = decimalsOf(step);
  const round = (v: number) => Number(v.toFixed(decimals + 2));
  const ticks: number[] = [];
  for (let i = 0; bottom + i * step <= top + step / 1e6; i++) ticks.push(round(bottom + i * step));
  return { domain: [round(bottom), round(top)], ticks, decimals };
}

/** `[min, max]` nilai nyata sensor pada baris grafik; `[]` bila tidak ada. */
export function seriesExtent(rows: readonly ChartRow[], key: SeriesKey): number[] {
  let min = Infinity;
  let max = -Infinity;
  for (const row of rows) {
    const v = row[key];
    if (v === null) continue;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return min === Infinity ? [] : [min, max];
}

/** Jumlah nilai nyata sensor di dalam [fromMs, toMs] pada buffer (sebelum decimation). */
export function pointCount(buffer: SeriesBuffer, key: SeriesKey, fromMs: number, toMs: number): number {
  let count = 0;
  const column = buffer[key];
  for (let i = 0; i < buffer.ts.length; i++)
    if (buffer.ts[i] >= fromMs && buffer.ts[i] <= toMs && column[i] !== null) count += 1;
  return count;
}

/** Jumlah baris buffer (nilai apa pun) di dalam [fromMs, toMs]. */
export function rowCount(buffer: SeriesBuffer, fromMs: number, toMs: number): number {
  let count = 0;
  for (let i = 0; i < buffer.ts.length; i++) if (buffer.ts[i] >= fromMs && buffer.ts[i] <= toMs) count += 1;
  return count;
}

/** Lebar wadah (px) di bawah ini memakai sumbu Y dan margin yang lebih sempit. */
const COMPACT_CHART_PX = 480;

/**
 * Ukuran sumbu Y dan margin grafik. Di ponsel sumbu dipersempit supaya plot
 * tidak habis dimakan label (lebar kelipatan 8 px).
 */
export function chartInsets(containerWidthPx: number) {
  const compact = containerWidthPx < COMPACT_CHART_PX;
  const yAxisWidth = compact ? 64 : 80;
  // Atas 24 px: label Maks (24 px + jarak 12 px di atas titik) muat di atas plot,
  // karena yAxis menjaga titik ekstrem ≥ 10 % tinggi plot dari tepi.
  const margin = { top: 24, right: compact ? 16 : 24, left: 8, bottom: 4 };
  return { yAxisWidth, margin, insetLeft: margin.left + yAxisWidth, insetRight: margin.right };
}

export interface XTick {
  ts: number;
  /** Baris atas: jam, atau tanggal untuk tick harian. */
  time: string;
  /** Baris bawah: tanggal pada tick pertama dan saat hari WIB berganti. */
  date: string | null;
}

/** Tick X sejajar jam WIB (`axisStepMs`), dengan tanggal hanya bila perlu. */
export function xTicks(fromMs: number, toMs: number, locale: Locale): XTick[] {
  const durationMs = toMs - fromMs;
  const step = axisStepMs(durationMs);
  let previousDay: string | null = null;
  return axisTicks(fromMs, toMs, step).map((ts) => {
    if (step >= DAY) return { ts, time: formatShortDate(locale, ts), date: null };
    const day = toWibParts(new Date(ts)).date;
    const date = day !== previousDay ? formatShortDate(locale, ts) : null;
    previousDay = day;
    return { ts, time: formatAxisTick(ts, durationMs), date };
  });
}

/**
 * Judul sumbu X. Bucket 0,5 dtk: jarak titik nyata (`intervalMs`, cadangan
 * langkah bucket). Bucket lebih besar: tiap titik adalah rata-rata per bucket.
 * Pada bucket 0,5 dtk tiap titik = satu baris, jadi jumlah baris ringkasan
 * (`rawCount`, sama dengan tile rata-rata) dipakai bila ada; selain itu jumlah bucket.
 */
export function xTitle(a: {
  stepMs: number;
  intervalMs: number | null;
  /** Jumlah bucket berisi di buffer grafik. */
  count: number;
  /** Jumlah baris dari ringkasan rentang; null = belum ada. */
  rawCount?: number | null;
  locale: Locale;
}): TextRef {
  const shown = a.stepMs <= STEP_MS && a.rawCount != null ? a.rawCount : a.count;
  const count = formatNumber(a.locale, shown, 0);
  if (a.stepMs > STEP_MS)
    return {
      key: "chart.xTitleBucket",
      params: { bucket: formatSampleInterval(a.stepMs, a.locale) ?? "—", count },
    };
  const interval = formatSampleInterval(a.intervalMs ?? a.stepMs, a.locale) ?? "—";
  return { key: "chart.xTitle", params: { interval, count } };
}

/** Judul sumbu Y per sensor. */
export function yTitleKey(sensor: SeriesKey): MessageKey {
  if (sensor === "temp") return "chart.yTemp";
  if (sensor === "hum") return "chart.yHum";
  return "chart.yAdc";
}
