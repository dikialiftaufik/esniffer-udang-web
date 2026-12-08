/**
 * Buffer kolom 0,5 dtk untuk grafik sensor + decimation M4 per piksel.
 * Modul murni (tanpa React) agar mudah diuji dan murah dipanggil tiap tick.
 */

import { WIB_OFFSET_MINUTES, formatWibTime, toWibParts } from "../../../shared/time/datetime.ts";
import type { StreamTick } from "../hooks/useChamberStream.ts";

export const STEP_MS = 500;
/** Jarak antar-baris di atas ini dianggap putus data (jitter 1,5 dtk tidak). */
export const GAP_MS = 2000;

/** Bentuk `data` API series format=columns. */
export interface SeriesColumnsDto {
  startMs: number;
  stepMs: number;
  i: number[];
  mq137Raw?: (number | null)[];
  mq136Raw?: (number | null)[];
  mq4Raw?: (number | null)[];
}

/** ts naik ketat, kelipatan STEP_MS; keempat array sama panjang. */
export interface SeriesBuffer {
  ts: number[];
  mq137: (number | null)[];
  mq136: (number | null)[];
  mq4: (number | null)[];
}

export interface ChartRow {
  ts: number;
  mq137: number | null;
  mq136: number | null;
  mq4: number | null;
}

/** Kolom seri gas pada satu baris grafik. */
export const SERIES_KEYS = ["mq137", "mq136", "mq4"] as const;
export type SeriesKey = (typeof SERIES_KEYS)[number];

export interface ChartRowAnalysis {
  /**
   * ts titik yang tidak punya tetangga bernilai di kiri maupun kanan. Recharts
   * tidak menggambar segmen untuk titik seperti itu, jadi ChartPanel wajib
   * memberinya marker agar pembacaan tunggal (alat mengirim jarang) tetap tampak.
   */
  isolated: Record<SeriesKey, Set<number>>;
  /** Jumlah baris bernilai nyata per seri di jendela; 0 = seri tanpa data. */
  counts: Record<SeriesKey, number>;
}

/**
 * Satu lintasan atas baris grafik: tandai titik terisolasi dan hitung nilai nyata
 * per seri. Baris penanda gap (semua null) tidak memutus status tetangga seri lain.
 */
export function analyzeChartRows(rows: ChartRow[]): ChartRowAnalysis {
  const isolated: Record<SeriesKey, Set<number>> = {
    mq137: new Set<number>(),
    mq136: new Set<number>(),
    mq4: new Set<number>(),
  };
  const counts: Record<SeriesKey, number> = { mq137: 0, mq136: 0, mq4: 0 };
  for (const key of SERIES_KEYS) {
    for (let i = 0; i < rows.length; i++) {
      if (rows[i][key] === null) continue;
      counts[key] += 1;
      const leftValue = i > 0 ? rows[i - 1][key] : null;
      const rightValue = i + 1 < rows.length ? rows[i + 1][key] : null;
      if (leftValue === null && rightValue === null) isolated[key].add(rows[i].ts);
    }
  }
  return { isolated, counts };
}

export const EMPTY_BUFFER: SeriesBuffer = { ts: [], mq137: [], mq136: [], mq4: [] };

export function decodeColumns(dto: SeriesColumnsDto): SeriesBuffer {
  const n = dto.i.length;
  const ts = new Array<number>(n);
  for (let k = 0; k < n; k++) ts[k] = dto.startMs + dto.i[k] * dto.stepMs;
  const col = (c?: (number | null)[]) =>
    Array.from({ length: n }, (_, k) => c?.[k] ?? null);
  return {
    ts,
    mq137: col(dto.mq137Raw),
    mq136: col(dto.mq136Raw),
    mq4: col(dto.mq4Raw),
  };
}

export function tickToBuffer(tick: StreamTick): SeriesBuffer {
  const ms = Date.parse(tick.measuredAt);
  if (!Number.isFinite(ms)) return { ts: [], mq137: [], mq136: [], mq4: [] };
  return {
    ts: [Math.floor(ms / STEP_MS) * STEP_MS],
    mq137: [tick.values.mq137Raw.value],
    mq136: [tick.values.mq136Raw.value],
    mq4: [tick.values.mq4Raw.value],
  };
}

export function lastTs(buf: SeriesBuffer): number | null {
  return buf.ts.length ? buf.ts[buf.ts.length - 1] : null;
}

function copyBuffer(b: SeriesBuffer): SeriesBuffer {
  return { ts: b.ts.slice(), mq137: b.mq137.slice(), mq136: b.mq136.slice(), mq4: b.mq4.slice() };
}

/** Gabung per ts; ts sama → nilai incoming menang; hasil urut naik. */
export function mergeBuffers(base: SeriesBuffer, incoming: SeriesBuffer): SeriesBuffer {
  const m = incoming.ts.length;
  if (m === 0) return base;
  const baseLast = lastTs(base);
  let sorted = true;
  for (let k = 1; k < m; k++) {
    if (incoming.ts[k] <= incoming.ts[k - 1]) { sorted = false; break; }
  }
  // Jalur cepat: semua incoming berada setelah ujung base.
  if (sorted && (baseLast === null || incoming.ts[0] > baseLast)) {
    const out = copyBuffer(base);
    for (let k = 0; k < m; k++) {
      out.ts.push(incoming.ts[k]);
      out.mq137.push(incoming.mq137[k]);
      out.mq136.push(incoming.mq136[k]);
      out.mq4.push(incoming.mq4[k]);
    }
    return out;
  }
  const order = Array.from({ length: m }, (_, k) => k).sort(
    (a, b) => incoming.ts[a] - incoming.ts[b],
  );
  const out: SeriesBuffer = { ts: [], mq137: [], mq136: [], mq4: [] };
  const pushBase = (k: number) => {
    out.ts.push(base.ts[k]);
    out.mq137.push(base.mq137[k]);
    out.mq136.push(base.mq136[k]);
    out.mq4.push(base.mq4[k]);
  };
  const pushInc = (k: number) => {
    out.ts.push(incoming.ts[k]);
    out.mq137.push(incoming.mq137[k]);
    out.mq136.push(incoming.mq136[k]);
    out.mq4.push(incoming.mq4[k]);
  };
  let a = 0;
  let b = 0;
  while (a < base.ts.length || b < m) {
    if (b >= m) { pushBase(a++); continue; }
    const incTs = incoming.ts[order[b]];
    if (a >= base.ts.length || incTs < base.ts[a]) {
      pushInc(order[b++]);
    } else if (incTs === base.ts[a]) {
      a++; // ditimpa incoming
    } else {
      pushBase(a++);
    }
  }
  // Buang duplikat ts di dalam incoming sendiri (yang terakhir menang).
  for (let k = out.ts.length - 1; k > 0; k--) {
    if (out.ts[k] === out.ts[k - 1]) {
      for (const arr of [out.ts, out.mq137, out.mq136, out.mq4] as unknown[][]) {
        arr.splice(k - 1, 1);
      }
    }
  }
  return out;
}

function lowerBound(ts: number[], x: number): number {
  let lo = 0;
  let hi = ts.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (ts[mid] < x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Ambil baris dengan fromMs ≤ ts ≤ toMs. */
export function trimBuffer(buf: SeriesBuffer, fromMs: number, toMs: number): SeriesBuffer {
  const lo = lowerBound(buf.ts, fromMs);
  const hi = lowerBound(buf.ts, toMs + 1);
  if (lo === 0 && hi === buf.ts.length) return buf;
  return {
    ts: buf.ts.slice(lo, hi),
    mq137: buf.mq137.slice(lo, hi),
    mq136: buf.mq136.slice(lo, hi),
    mq4: buf.mq4.slice(lo, hi),
  };
}

/** Sisipkan baris null di prev.ts + 1 bila jarak melebihi gapMs. */
export function insertGaps(rows: ChartRow[], gapMs: number = GAP_MS): ChartRow[] {
  const out: ChartRow[] = [];
  for (let k = 0; k < rows.length; k++) {
    if (k > 0 && rows[k].ts - rows[k - 1].ts > gapMs) {
      out.push({ ts: rows[k - 1].ts + 1, mq137: null, mq136: null, mq4: null });
    }
    out.push(rows[k]);
  }
  return out;
}

/**
 * Inti M4 (satu-satunya): per kolom (sejajar epoch) simpan baris pertama,
 * terakhir, min/max tiap sensor, plus baris penanda gap (semua null).
 * Bekerja langsung di kolom tanpa membuat objek per titik. Bila `withGaps`,
 * baris gap disisipkan inline seperti insertGaps. Kunci i = baris nyata,
 * i - 0,5 = baris gap sintetis tepat sebelum baris i.
 * Baris nyata di tepi deret null (sebelum/sesudah gap atau baris semua-null)
 * selalu disimpan, dan satu deret baris semua-null beruntun diringkas jadi
 * satu baris null (garis tetap putus, tanpa ribuan baris null ke Recharts).
 */
function m4(t: SeriesBuffer, binMs: number, withGaps: boolean): ChartRow[] {
  const cols = [t.mq137, t.mq136, t.mq4];
  const out: ChartRow[] = [];
  let keep: number[] = [];
  let col = NaN;
  const minV = [0, 0, 0];
  const maxV = [0, 0, 0];
  const minI = [-1, -1, -1];
  const maxI = [-1, -1, -1];
  let lastOutNull = false;
  const isNullRow = (i: number) =>
    t.mq137[i] === null && t.mq136[i] === null && t.mq4[i] === null;

  const flush = () => {
    for (let s = 0; s < 3; s++) {
      if (minI[s] >= 0) keep.push(minI[s], maxI[s]);
    }
    keep.sort((a, b) => a - b);
    let prev = -1;
    for (const key of keep) {
      if (key === prev) continue;
      prev = key;
      const r: ChartRow = Number.isInteger(key)
        ? { ts: t.ts[key], mq137: t.mq137[key], mq136: t.mq136[key], mq4: t.mq4[key] }
        : { ts: t.ts[key - 0.5] + 1, mq137: null, mq136: null, mq4: null };
      const isNull = r.mq137 === null && r.mq136 === null && r.mq4 === null;
      // satu baris null per deret null beruntun (lintas kolom)
      if (isNull && lastOutNull) continue;
      lastOutNull = isNull;
      out.push(r);
    }
    keep = [];
    minI.fill(-1);
    maxI.fill(-1);
  };
  const enter = (ts: number, key: number) => {
    const k = Math.floor(ts / binMs);
    if (k !== col) {
      if (keep.length) flush();
      col = k;
      keep.push(key); // pertama di kolom
    }
  };
  const n = t.ts.length;
  let gapBefore = false;
  let prevNull = false; // baris sebelumnya (nyata atau gap sintetis) semua null
  for (let i = 0; i < n; i++) {
    if (gapBefore) {
      enter(t.ts[i - 1] + 1, i - 0.5);
      keep.push(i - 0.5); // penanda gap
      prevNull = true;
    }
    enter(t.ts[i], i);
    let allNull = true;
    for (let s = 0; s < 3; s++) {
      const v = cols[s][i];
      if (v === null) continue;
      allNull = false;
      if (minI[s] < 0 || v < minV[s]) { minV[s] = v; minI[s] = i; }
      if (maxI[s] < 0 || v > maxV[s]) { maxV[s] = v; maxI[s] = i; }
    }
    // null: cukup baris pertama deret; nyata: pertama sesudah deret null
    if (allNull ? !prevNull : prevNull) keep.push(i);
    prevNull = allNull;
    // baris terakhir kolom; baris berikutnya bisa berupa gap sintetis (ts + 1)
    gapBefore = withGaps && i + 1 < n && t.ts[i + 1] - t.ts[i] > GAP_MS;
    const nextTs = i === n - 1 ? NaN : gapBefore ? t.ts[i] + 1 : t.ts[i + 1];
    // akhir deret nyata (sebelum gap / baris semua-null) juga dianggap "terakhir"
    const endsRun = !allNull && (gapBefore || (i + 1 < n && isNullRow(i + 1)));
    if (i === n - 1 || endsRun || Math.floor(nextTs / binMs) !== col) keep.push(i);
  }
  if (keep.length) flush();
  return out;
}

/** M4 atas baris yang sudah (atau tidak perlu) berisi penanda gap. */
export function decimate(rows: ChartRow[], binMs: number): ChartRow[] {
  return m4(
    {
      ts: rows.map((r) => r.ts),
      mq137: rows.map((r) => r.mq137),
      mq136: rows.map((r) => r.mq136),
      mq4: rows.map((r) => r.mq4),
    },
    binMs,
    false,
  );
}

export function binMsFor(rangeMs: number, plotWidthPx: number): number {
  return Math.ceil(rangeMs / Math.max(plotWidthPx, 1) / STEP_MS) * STEP_MS;
}

/**
 * Trim ke jendela, sisipkan gap, lalu M4 per piksel. Decimation dilewati
 * bila baris ≤ 2 × lebar plot; hasilnya setara decimate(insertGaps(rows)).
 */
export function toChartRows(
  buf: SeriesBuffer,
  window: { fromMs: number; toMs: number; plotWidthPx: number },
): ChartRow[] {
  const t = trimBuffer(buf, window.fromMs, window.toMs);
  const n = t.ts.length;
  if (n > 2 * window.plotWidthPx) {
    const binMs = binMsFor(window.toMs - window.fromMs, window.plotWidthPx);
    return m4(t, binMs, true);
  }
  const rows: ChartRow[] = new Array(n);
  for (let k = 0; k < n; k++) {
    rows[k] = { ts: t.ts[k], mq137: t.mq137[k], mq136: t.mq136[k], mq4: t.mq4[k] };
  }
  return insertGaps(rows);
}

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
