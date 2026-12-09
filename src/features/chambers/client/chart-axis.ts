/**
 * Sumbu waktu dan label grafik (WIB). Modul murni; `series.ts` mengekspor ulang
 * semuanya agar pemakai lama tetap berjalan.
 */

import { WIB_OFFSET_MINUTES, formatWibTime, toWibParts } from "../../../shared/time/datetime.ts";

/** ≤ 15 menit → HH:mm:ss, selain itu HH:mm (tanpa " WIB"). */
export function formatAxisTick(ts: number, rangeMs: number): string {
  return formatWibTime(new Date(ts), { seconds: rangeMs <= 15 * 60_000, label: false });
}

/** Contoh: "10:15:30.5 WIB". */
export function formatTooltipLabel(ts: number): string {
  return formatWibTime(new Date(ts), { fraction: true });
}

/**
 * Label waktu tooltip dengan tanggal dan persepuluh detik:
 * "08/12/2026 14:01:21.5 WIB". Persepuluh detik penting karena data grafik
 * beresolusi 0,5 dtk — dua pembacaan bisa berada di detik yang sama.
 */
export function formatTooltipTimestamp(ts: number): string {
  const date = new Date(ts);
  const [year, month, day] = toWibParts(date).date.split("-");
  return `${day}/${month}/${year} ${formatWibTime(date, { fraction: true })}`;
}

/** Rentang waktu grafik yang tersedia (tombol rentang). */
export const TIME_RANGES = ["30s", "1m", "15m", "1h", "6h", "24h"] as const;
export type TimeRange = (typeof TIME_RANGES)[number];

/** Durasi tiap rentang dalam milidetik. */
export const RANGE_DURATIONS: Record<TimeRange, number> = {
  "30s": 30 * 1000,
  "1m": 60 * 1000,
  "15m": 15 * 60 * 1000,
  "1h": 60 * 60 * 1000,
  "6h": 6 * 60 * 60 * 1000,
  "24h": 24 * 60 * 60 * 1000,
};

/** Jarak tick sumbu X per rentang: jam bulat WIB (mis. 24 jam → tiap 3 jam). */
export const AXIS_STEP_MS: Record<string, number> = {
  "30s": 5_000,
  "1m": 10_000,
  "15m": 120_000,
  "1h": 600_000,
  "6h": 3_600_000,
  "24h": 10_800_000,
};

/** Tick sumbu X: kelipatan stepMs sejajar jam WIB di dalam [fromMs, toMs]. */
export function axisTicks(fromMs: number, toMs: number, stepMs: number): number[] {
  const off = WIB_OFFSET_MINUTES * 60_000;
  const ticks: number[] = [];
  if (!(stepMs > 0)) return ticks;
  for (let t = Math.ceil((fromMs + off) / stepMs) * stepMs - off; t <= toMs; t += stepMs) {
    ticks.push(t);
  }
  return ticks;
}
