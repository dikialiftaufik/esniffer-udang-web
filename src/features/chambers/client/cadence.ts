/**
 * Kerapatan data grafik: berapa jarak sebenarnya antar-pembacaan yang
 * tersimpan pada jendela waktu.
 *
 * Grafik selalu diminta pada bucket 0,5 dtk, tetapi alat dapat mengirim lebih
 * lambat (mis. ~1 dtk saat menunggu ACK). Angka ini yang menjelaskan mengapa
 * tooltip dan garis hanya melangkah 1 dtk walau resolusi grafik 0,5 dtk —
 * bukan tebakan, melainkan median selisih timestamp yang benar-benar ada.
 */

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

/** Contoh: 500 → "0,5 dtk"; 1000 → "1,0 dtk"; 12000 → "12 dtk". */
export function formatSampleInterval(ms: number | null): string | null {
  if (ms === null || !Number.isFinite(ms) || ms <= 0) return null;
  const seconds = ms / 1000;
  const text = seconds < 10 ? seconds.toFixed(1) : String(Math.round(seconds));
  return `${text.replace(".", ",")} dtk`;
}
