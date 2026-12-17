/**
 * Jenis grafik sensor yang dipilih pengguna, dan turunan datanya (baseline,
 * kolom rentang, ruang kosong kanan). Modul murni (tanpa React).
 *
 * Jenisnya dipilih yang masuk akal untuk deret waktu sensor: garis (dengan
 * penanda atau bertahap), area, baseline terhadap rata-rata (terbaca stabil
 * atau tidaknya), kolom, dan rentang min–maks. Jenis khas pasar saham (lilin,
 * Heikin Ashi, Renko) tidak dipakai: data kita nilai rata-rata per bucket,
 * bukan buka/tutup.
 */

import type { SensorPoint } from "./sensor-series.ts";

export const CHART_TYPES = ["line", "lineMarkers", "step", "area", "baseline", "columns", "range"] as const;
export type ChartType = (typeof CHART_TYPES)[number];

/** Jenis bawaan (tampilan grafik sebelumnya). */
export const DEFAULT_CHART_TYPE: ChartType = "area";

/** Kelompok di menu, dipisah garis tipis: garis, area, batang. */
export const CHART_TYPE_GROUPS: readonly (readonly ChartType[])[] = [
  ["line", "lineMarkers", "step"],
  ["area", "baseline"],
  ["columns", "range"],
];

/** Nilai tersimpan yang tidak dikenal (atau kosong) kembali ke bawaan. */
export function parseChartType(raw: string | null | undefined): ChartType {
  return CHART_TYPES.find((type) => type === raw) ?? DEFAULT_CHART_TYPE;
}

/** Kolom harus berawal dari nol; kolom terpotong melebih-lebihkan selisih. */
export function needsZeroBase(type: ChartType): boolean {
  return type === "columns";
}

/** Titik penanda hanya untuk "garis dengan penanda" dan bila tidak lebih rapat dari 8 px. */
export function showsMarkers(type: ChartType, pointCount: number, plotWidthPx: number): boolean {
  return type === "lineMarkers" && pointCount <= plotWidthPx / 8;
}

/** Lebar kolom: 70 % jarak antartitik, 1–24 px. */
export function barSizePx(plotWidthPx: number, pointCount: number): number {
  if (pointCount <= 0) return 24;
  return Math.round(Math.min(24, Math.max(1, (plotWidthPx / pointCount) * 0.7)));
}

export interface BaselinePoint {
  ts: number;
  value: number | null;
  /** max(nilai, dasar): area di atas dasar. */
  above: number | null;
  /** min(nilai, dasar): area di bawah dasar. */
  below: number | null;
}

/**
 * Pisahkan deret terhadap `base` untuk dua area berwarna. Bila dua titik
 * berurutan berada di sisi berbeda, titik potong disisipkan agar warna
 * berganti tepat di dasar, bukan di tengah segmen. Titik putus tetap putus.
 */
export function baselineSplit(points: readonly SensorPoint[], base: number): BaselinePoint[] {
  const out: BaselinePoint[] = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const prev = i > 0 ? points[i - 1] : null;
    if (p.value === null) {
      out.push({ ts: p.ts, value: null, above: null, below: null });
      continue;
    }
    if (prev && prev.value !== null && (prev.value - base) * (p.value - base) < 0) {
      const ts = Math.round(prev.ts + ((base - prev.value) / (p.value - prev.value)) * (p.ts - prev.ts));
      if (ts > prev.ts && ts < p.ts) out.push({ ts, value: base, above: base, below: base });
    }
    out.push({ ts: p.ts, value: p.value, above: Math.max(p.value, base), below: Math.min(p.value, base) });
  }
  return out;
}

export interface RangeBin {
  /** Tengah kolom waktu. */
  ts: number;
  low: number;
  high: number;
  /** Untuk kolom mengambang Recharts. */
  range: [number, number];
}

/** Min dan maks tiap kolom waktu (lebar tetap) pada [fromMs, toMs]; kolom kosong dilewati. */
export function toRangeBins(
  points: readonly SensorPoint[],
  fromMs: number,
  toMs: number,
  bins: number,
): RangeBin[] {
  const count = Math.max(1, Math.floor(bins));
  const binMs = (toMs - fromMs) / count;
  if (!(binMs > 0)) return [];
  const lows = new Array<number>(count).fill(Infinity);
  const highs = new Array<number>(count).fill(-Infinity);
  for (const p of points) {
    if (p.value === null || p.ts < fromMs || p.ts > toMs) continue;
    const index = Math.min(count - 1, Math.floor((p.ts - fromMs) / binMs));
    if (p.value < lows[index]) lows[index] = p.value;
    if (p.value > highs[index]) highs[index] = p.value;
  }
  const out: RangeBin[] = [];
  for (let i = 0; i < count; i++) {
    if (lows[i] === Infinity) continue;
    out.push({ ts: Math.round(fromMs + (i + 0.5) * binMs), low: lows[i], high: highs[i], range: [lows[i], highs[i]] });
  }
  return out;
}

/** Bagian rentang yang dikosongkan di kanan (sekitar 10 %), minimal 8 langkah bucket. */
const HEADROOM_FRACTION = 0.1;
const MIN_HEADROOM_STEPS = 8;

/**
 * Ruang kosong di kanan ujung jendela, supaya pengguna melihat di mana data
 * berakhir dan tempat nilai berikutnya muncul (tidak menebak). Pada jendela
 * live ruang ini terisi seiring data masuk. Kelipatan langkah bucket.
 */
export function futureHeadroomMs(a: { spanMs: number; stepMs: number }): number {
  if (!(a.spanMs > 0) || !(a.stepMs > 0)) return 0;
  const raw = Math.max(a.spanMs * HEADROOM_FRACTION, MIN_HEADROOM_STEPS * a.stepMs);
  return Math.ceil(raw / a.stepMs) * a.stepMs;
}
