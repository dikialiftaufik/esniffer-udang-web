/**
 * Aritmetika mode riwayat: awal jendela saat masuk riwayat, geser satu
 * rentang, dan validasi input "Mulai dari (WIB)". Murni tanpa React.
 */

import type { MessageKey } from "../../../client/i18n/translate.ts";
import { parseWibInput } from "../../../shared/time/wib-input.ts";
import type { TimeWindow } from "./ranges.ts";

const MINUTE = 60_000;

/**
 * Awal riwayat saat pengguna masuk mode riwayat: awal jendela yang sedang
 * tampil, dibulatkan turun ke menit (input `datetime-local` per menit), jadi
 * grafik tidak melompat ke jendela lain.
 */
export function historyStartFor(window: TimeWindow): number {
  return Math.floor(window.fromMs / MINUTE) * MINUTE;
}

/** Sebelumnya (−1) / Berikutnya (+1): tepat satu rentang. */
export function shiftStart(startMs: number, rangeMs: number, direction: -1 | 1): number {
  return startMs + direction * rangeMs;
}

/** Berikutnya hanya bila awal barunya tidak di masa depan. */
export function canGoNext(startMs: number, rangeMs: number, nowMs: number): boolean {
  return startMs + rangeMs <= nowMs;
}

/**
 * Nilai input `datetime-local` (WIB) → awal jendela. Kosong/tidak lengkap →
 * `history.startInvalid`; di masa depan → `history.startError`.
 */
export function parseStart(
  value: string,
  nowMs: number,
): { startMs: number } | { errorKey: MessageKey } {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) return { errorKey: "history.startInvalid" };
  const parsed = parseWibInput(value);
  if (!parsed.date || parsed.error) return { errorKey: "history.startInvalid" };
  const startMs = parsed.date.getTime();
  if (startMs > nowMs) return { errorKey: "history.startError" };
  return { startMs };
}
