/**
 * Deret satu sensor untuk grafik. Hanya titik nyata sensor itu (tanpa baris
 * null milik sensor lain), garis putus hanya di celah sungguhan, lalu M4 per
 * piksel. Modul murni (tanpa React).
 *
 * Mengapa per sensor: sensor yang lebih lambat dari bucket 0,5 dtk (DHT22)
 * null di baris-baris sela; di grafik lima-sensor tiap titiknya "terisolasi"
 * dan tidak tersambung. Di sini baris null dibuang sebelum celah dinilai.
 */

import { GAP_MS, binMsFor, gapMsFor, type ChartRow, type SeriesBuffer, type SeriesKey } from "./series.ts";

/** Indeks pertama di `sorted` yang ≥ x. */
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

/** Satu titik grafik; `value: null` adalah penanda putus garis. */
export interface SensorPoint {
  ts: number;
  value: number | null;
}

/** Batas atas pelebaran ambang lewat irama; di atasnya dianggap alat putus. */
const MAX_ADAPTIVE_GAP_MS = 60_000;
/** Jumlah selisih yang disampel untuk median (menjaga biaya tiap pembaruan live). */
const MEDIAN_SAMPLES = 512;

/**
 * Ambang selisih dua titik nyata yang dianggap alat putus: tiga kali irama
 * (median selisih), tidak kurang dari ambang bucket (`gapMsFor`) dan tidak
 * lebih dari 60 dtk kecuali bucket-nya sendiri lebih besar.
 */
export function gapThresholdMs(realTs: readonly number[], stepMs: number): number {
  const floor = Math.max(GAP_MS, gapMsFor(stepMs));
  if (realTs.length < 3) return floor;
  const stride = Math.max(1, Math.floor((realTs.length - 1) / MEDIAN_SAMPLES));
  const deltas: number[] = [];
  for (let i = stride; i < realTs.length; i += stride) {
    const delta = realTs[i] - realTs[i - stride];
    if (delta > 0) deltas.push(delta / stride);
  }
  if (deltas.length === 0) return floor;
  deltas.sort((a, b) => a - b);
  const median = deltas[Math.floor(deltas.length / 2)];
  return Math.max(floor, Math.min(3 * median, MAX_ADAPTIVE_GAP_MS));
}

/** ts titik nyata yang tidak punya tetangga tersambung (digambar sebagai titik). */
export function isolatedTs(points: readonly SensorPoint[]): Set<number> {
  const out = new Set<number>();
  for (let i = 0; i < points.length; i++) {
    if (points[i].value === null) continue;
    const left = i > 0 ? points[i - 1].value : null;
    const right = i + 1 < points.length ? points[i + 1].value : null;
    if (left === null && right === null) out.add(points[i].ts);
  }
  return out;
}

/** Titik nyata yang terisolasi (maksimal `limit`), untuk digambar sebagai titik. */
export function isolatedPoints(points: readonly SensorPoint[], limit: number): { ts: number; value: number }[] {
  const lone = isolatedTs(points);
  const out: { ts: number; value: number }[] = [];
  if (lone.size === 0) return out;
  for (const p of points) {
    if (p.value !== null && lone.has(p.ts)) out.push({ ts: p.ts, value: p.value });
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * Titik grafik satu sensor di [fromMs, toMs]. Bila titik ≤ 2 × lebar plot semua
 * dipertahankan; selain itu M4 (pertama, terakhir, min, maks per kolom piksel)
 * dengan awal dan akhir tiap deret tak-putus selalu disimpan.
 */
export function toSensorPoints(
  buf: SeriesBuffer,
  key: SeriesKey,
  w: { fromMs: number; toMs: number; plotWidthPx: number; stepMs: number },
): SensorPoint[] {
  // Baca langsung rentang indeks jendela (tanpa menyalin kolom buffer): dipanggil
  // tiap frame saat zoom/geser dan tiap 0,5 dtk saat live.
  const column = buf[key];
  const first = lowerBound(buf.ts, w.fromMs);
  const end = lowerBound(buf.ts, w.toMs + 1);
  const ts: number[] = [];
  const value: number[] = [];
  for (let i = first; i < end; i++) {
    const v = column[i];
    if (v === null || !Number.isFinite(v)) continue;
    ts.push(buf.ts[i]);
    value.push(v);
  }
  const n = ts.length;
  if (n === 0) return [];
  const threshold = gapThresholdMs(ts, w.stepMs);
  const gapAfter = (i: number) => i + 1 < n && ts[i + 1] - ts[i] > threshold;

  const keep: number[] = [];
  if (n <= 2 * Math.max(w.plotWidthPx, 1)) {
    for (let i = 0; i < n; i++) keep.push(i);
  } else {
    const binMs = binMsFor(w.toMs - w.fromMs, w.plotWidthPx);
    let bin = NaN;
    let first = 0;
    let lo = 0;
    let hi = 0;
    const flush = (last: number) => {
      const picks = new Set([first, lo, hi, last]);
      for (const i of [...picks].sort((a, b) => a - b)) keep.push(i);
    };
    for (let i = 0; i < n; i++) {
      const b = Math.floor(ts[i] / binMs);
      if (b !== bin) {
        if (i > 0) flush(i - 1);
        bin = b;
        first = lo = hi = i;
      } else {
        if (value[i] < value[lo]) lo = i;
        if (value[i] > value[hi]) hi = i;
      }
      // Akhir deret (sebelum celah) memaksa kolom ditutup agar tepinya tersimpan.
      if (gapAfter(i)) {
        flush(i);
        bin = NaN;
      }
    }
    if (!Number.isNaN(bin)) flush(n - 1);
  }

  const out: SensorPoint[] = [];
  for (let k = 0; k < keep.length; k++) {
    const i = keep[k];
    out.push({ ts: ts[i], value: value[i] });
    if (k + 1 < keep.length && keep[k + 1] === i + 1 && gapAfter(i)) out.push({ ts: ts[i] + 1, value: null });
  }
  return out;
}

/** Titik terendah dan tertinggi di `points` (untuk penanda saat di-zoom); null bila tidak ada nilai. */
export function viewExtremes(points: readonly SensorPoint[]): {
  min: { ts: number; value: number } | null;
  max: { ts: number; value: number } | null;
} {
  let min: { ts: number; value: number } | null = null;
  let max: { ts: number; value: number } | null = null;
  for (const p of points) {
    if (p.value === null) continue;
    if (!min || p.value < min.value) min = { ts: p.ts, value: p.value };
    if (!max || p.value > max.value) max = { ts: p.ts, value: p.value };
  }
  return { min, max };
}

/** Baris buffer terdekat dengan `ts` dalam `toleranceMs`; null bila tidak ada. */
export function nearestRow(buf: SeriesBuffer, ts: number, toleranceMs: number): ChartRow | null {
  const n = buf.ts.length;
  if (n === 0 || !Number.isFinite(ts)) return null;
  let lo = 0;
  let hi = n;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (buf.ts[mid] < ts) lo = mid + 1;
    else hi = mid;
  }
  let best = -1;
  let bestDelta = Infinity;
  for (const i of [lo - 1, lo]) {
    if (i < 0 || i >= n) continue;
    const delta = Math.abs(buf.ts[i] - ts);
    if (delta < bestDelta) {
      best = i;
      bestDelta = delta;
    }
  }
  if (best < 0 || bestDelta > toleranceMs) return null;
  return {
    ts: buf.ts[best],
    mq137: buf.mq137[best],
    mq136: buf.mq136[best],
    mq4: buf.mq4[best],
    temp: buf.temp[best],
    hum: buf.hum[best],
  };
}
