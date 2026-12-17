/**
 * Kerapatan data grafik: berapa jarak sebenarnya antar-pembacaan yang
 * tersimpan pada jendela waktu.
 *
 * Grafik selalu diminta pada bucket 0,5 dtk, tetapi alat dapat mengirim lebih
 * lambat (mis. ~1 dtk saat menunggu ACK). Angka ini yang menjelaskan mengapa
 * tooltip dan garis hanya melangkah 1 dtk walau resolusi grafik 0,5 dtk —
 * bukan tebakan, melainkan median selisih timestamp yang benar-benar ada.
 */

import { formatNumber } from "../../../client/i18n/format.ts";
import { translate, type Locale } from "../../../client/i18n/translate.ts";

/** Jumlah timestamp terbaru yang dipakai untuk median. */
const SAMPLE_LIMIT = 1024;

function lowerBound(sorted: readonly number[], x: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (sorted[mid] < x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * Median jarak antar-timestamp di dalam [fromMs, toMs] (ms), atau null bila
 * kurang dari dua pembacaan. Median dipakai agar jeda panjang (alat berhenti)
 * tidak menggeser hasil.
 */
export function sampleIntervalMs(
  timestamps: readonly number[],
  fromMs: number,
  toMs: number,
): number | null {
  // `timestamps` urut naik: cari jendela dengan pencarian biner dan sampel hanya
  // ujung terbarunya. Dipanggil tiap 0,5 dtk saat live, jadi tidak boleh
  // menyalin dan mengurutkan ratusan ribu timestamp (rentang 1 hari).
  const start = lowerBound(timestamps, fromMs);
  const end = lowerBound(timestamps, toMs + 1);
  const from = Math.max(start, end - SAMPLE_LIMIT);
  if (end - from < 2) return null;
  const gaps: number[] = [];
  for (let index = from + 1; index < end; index++) {
    const delta = timestamps[index] - timestamps[index - 1];
    if (delta > 0) gaps.push(delta);
  }
  if (gaps.length === 0) return null;
  gaps.sort((a, b) => a - b);
  return gaps[Math.floor(gaps.length / 2)];
}

/**
 * Jarak titik dalam bahasa aktif. Contoh (id): 500 → "0,5 dtk"; 1000 →
 * "1,0 dtk"; 12000 → "12 dtk"; 300000 → "5 mnt". Juga dipakai untuk langkah
 * bucket grafik ("rata-rata per 5 dtk").
 */
export function formatSampleInterval(ms: number | null, locale: Locale): string | null {
  if (ms === null || !Number.isFinite(ms) || ms <= 0) return null;
  const seconds = ms / 1000;
  if (seconds >= 60 && seconds % 60 === 0)
    return translate(locale, "interval.minutes", { value: formatNumber(locale, seconds / 60, 0) });
  const value = formatNumber(locale, seconds, seconds < 10 ? 1 : 0);
  return translate(locale, "interval.seconds", { value });
}
