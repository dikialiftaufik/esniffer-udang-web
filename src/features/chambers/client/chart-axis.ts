/**
 * Sumbu waktu grafik (WIB). Modul murni; `series.ts` mengekspor ulang
 * semuanya. Jarak tick per rentang ada di `ranges.ts` (`axisStepMs`).
 */

import { WIB_OFFSET_MINUTES, formatWibTime } from "../../../shared/time/datetime.ts";

/** ≤ 15 menit → HH:mm:ss, selain itu HH:mm (tanpa " WIB"). */
export function formatAxisTick(ts: number, rangeMs: number): string {
  return formatWibTime(new Date(ts), { seconds: rangeMs <= 15 * 60_000, label: false });
}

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
