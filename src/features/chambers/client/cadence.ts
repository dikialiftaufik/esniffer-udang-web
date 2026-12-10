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
  const inWindow = timestamps.filter((ts) => ts >= fromMs && ts <= toMs);
  if (inWindow.length < 2) return null;
  const gaps: number[] = [];
  for (let index = 1; index < inWindow.length; index++) {
    const delta = inWindow[index] - inWindow[index - 1];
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
