/**
 * Buffer kolom untuk grafik sensor + decimation M4 per piksel. Langkah kolom
 * 0,5 dtk untuk rentang ≤ 1 hari, lebih besar untuk rentang yang lebih panjang.
 * Modul murni (tanpa React) agar mudah diuji dan murah dipanggil tiap tick.
 */

import type { StreamTick } from "../hooks/useChamberStream.ts";

export const STEP_MS = 500;
/** Jarak antar-baris di atas ini dianggap putus data (jitter 1,5 dtk tidak). */
export const GAP_MS = 2000;

/**
 * Jarak antar-baris yang dianggap putus data untuk langkah bucket `stepMs`:
 * empat langkah, tidak kurang dari 2 dtk. Bucket 5 dtk yang berurutan jadi
 * tersambung, sedangkan bolong satu menit tetap putus.
 */
export function gapMsFor(stepMs: number): number {
  return Math.max(GAP_MS, 4 * stepMs);
}

/** Bentuk `data` API series format=columns. */
export interface SeriesColumnsDto {
  startMs: number;
  stepMs: number;
  i: number[];
  mq137Raw?: (number | null)[];
  mq136Raw?: (number | null)[];
  mq4Raw?: (number | null)[];
  temperatureC?: (number | null)[];
  humidityPercent?: (number | null)[];
}

/** Kolom nilai pada satu baris grafik, urutan tetap. */
export const SERIES_KEYS = ["mq137", "mq136", "mq4", "temp", "hum"] as const;
export type SeriesKey = (typeof SERIES_KEYS)[number];

/** Tiga seri gas; dipakai komponen grafik gas yang lama. */
export const GAS_KEYS = ["mq137", "mq136", "mq4"] as const;
export type GasKey = (typeof GAS_KEYS)[number];

/** ts naik ketat, kelipatan langkah bucket; semua array sama panjang. */
export type SeriesBuffer = { ts: number[] } & Record<SeriesKey, (number | null)[]>;

export type ChartRow = { ts: number } & Record<SeriesKey, number | null>;

const BUFFER_COLUMNS = ["ts", ...SERIES_KEYS] as const;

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
  const isolated = {} as Record<SeriesKey, Set<number>>;
  const counts = {} as Record<SeriesKey, number>;
  for (const key of SERIES_KEYS) {
    isolated[key] = new Set<number>();
    counts[key] = 0;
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

function emptyBuffer(): SeriesBuffer {
  return { ts: [], mq137: [], mq136: [], mq4: [], temp: [], hum: [] };
}

export const EMPTY_BUFFER: SeriesBuffer = emptyBuffer();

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
    temp: col(dto.temperatureC),
    hum: col(dto.humidityPercent),
  };
}

/**
 * Titik dari satu tick SSE; null bila waktu ukurnya tidak diketahui. Hanya
 * waktu SYNCED/RECONSTRUCTED yang dihitung (sama dengan server), dan sensor
 * yang kualitasnya bukan OK menjadi null, bukan angka.
 */
export function tickPoint(tick: StreamTick): ChartRow | null {
  const ts = Date.parse(tick.measuredAt);
  if (!Number.isFinite(ts)) return null;
  if (
    tick.measurementTimeQuality !== "SYNCED" &&
    tick.measurementTimeQuality !== "RECONSTRUCTED"
  )
    return null;
  const valid = (cell: { value: number | null; quality: string }) =>
    cell.quality === "OK" && cell.value !== null && Number.isFinite(cell.value)
      ? cell.value
      : null;
  const { values } = tick;
  return {
    ts,
    mq137: valid(values.mq137Raw),
    mq136: valid(values.mq136Raw),
    mq4: valid(values.mq4Raw),
    temp: valid(values.temperatureC),
    hum: valid(values.humidityPercent),
  };
}

/** Tick sebagai buffer satu baris, ts disnap ke awal bucket `stepMs`. */
export function tickToBuffer(tick: StreamTick, stepMs: number = STEP_MS): SeriesBuffer {
  const point = tickPoint(tick);
  const out = emptyBuffer();
  if (!point) return out;
  out.ts.push(Math.floor(point.ts / stepMs) * stepMs);
  for (const key of SERIES_KEYS) out[key].push(point[key]);
  return out;
}

export function lastTs(buf: SeriesBuffer): number | null {
  return buf.ts.length ? buf.ts[buf.ts.length - 1] : null;
}

/** Terapkan `fn` ke tiap kolom buffer. */
function mapColumns(
  b: SeriesBuffer,
  fn: <T>(column: T[]) => T[],
): SeriesBuffer {
  return {
    ts: fn(b.ts),
    mq137: fn(b.mq137),
    mq136: fn(b.mq136),
    mq4: fn(b.mq4),
    temp: fn(b.temp),
    hum: fn(b.hum),
  };
}

function pushRow(out: SeriesBuffer, src: SeriesBuffer, k: number): void {
  for (const column of BUFFER_COLUMNS) (out[column] as unknown[]).push(src[column][k]);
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
    const out = mapColumns(base, (c) => c.slice());
    for (let k = 0; k < m; k++) pushRow(out, incoming, k);
    return out;
  }
  const order = Array.from({ length: m }, (_, k) => k).sort(
    (a, b) => incoming.ts[a] - incoming.ts[b],
  );
  const out = emptyBuffer();
  let a = 0;
  let b = 0;
  while (a < base.ts.length || b < m) {
    if (b >= m) { pushRow(out, base, a++); continue; }
    const incTs = incoming.ts[order[b]];
    if (a >= base.ts.length || incTs < base.ts[a]) {
      pushRow(out, incoming, order[b++]);
    } else if (incTs === base.ts[a]) {
      a++; // ditimpa incoming
    } else {
      pushRow(out, base, a++);
    }
  }
  // Buang duplikat ts di dalam incoming sendiri (yang terakhir menang).
  for (let k = out.ts.length - 1; k > 0; k--) {
    if (out.ts[k] === out.ts[k - 1]) {
      for (const column of BUFFER_COLUMNS) (out[column] as unknown[]).splice(k - 1, 1);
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
  return mapColumns(buf, (c) => c.slice(lo, hi));
}

const gapRow = (ts: number): ChartRow => ({
  ts,
  mq137: null,
  mq136: null,
  mq4: null,
  temp: null,
  hum: null,
});

/** Sisipkan baris null di prev.ts + 1 bila jarak melebihi gapMs. */
export function insertGaps(rows: ChartRow[], gapMs: number = GAP_MS): ChartRow[] {
  const out: ChartRow[] = [];
  for (let k = 0; k < rows.length; k++) {
    if (k > 0 && rows[k].ts - rows[k - 1].ts > gapMs) out.push(gapRow(rows[k - 1].ts + 1));
    out.push(rows[k]);
  }
  return out;
}

/**
 * Inti M4 (satu-satunya): per kolom (sejajar epoch) simpan baris pertama,
 * terakhir, min/max tiap sensor, plus baris penanda gap (semua null).
 * Bekerja langsung di kolom tanpa membuat objek per titik. Bila jarak antar-baris
 * melebihi `gapMs`, baris gap disisipkan inline seperti insertGaps (`Infinity` =
 * tanpa gap). Kunci i = baris nyata, i - 0,5 = baris gap sintetis tepat sebelum
 * baris i.
 * Baris nyata di tepi deret null (sebelum/sesudah gap atau baris semua-null)
 * selalu disimpan, dan satu deret baris semua-null beruntun diringkas jadi
 * satu baris null (garis tetap putus, tanpa ribuan baris null ke Recharts).
 * Baris null pertama tiap sensor di sebuah kolom juga disimpan: sensor yang
 * mati sebentar selagi sensor lain terus mengirim tetap tampak putus, bukan
 * dijembatani garis.
 */
function m4(t: SeriesBuffer, binMs: number, gapMs: number): ChartRow[] {
  const cols = SERIES_KEYS.map((key) => t[key]);
  const S = cols.length;
  const out: ChartRow[] = [];
  let keep: number[] = [];
  let col = NaN;
  const minV = new Array<number>(S).fill(0);
  const maxV = new Array<number>(S).fill(0);
  const minI = new Array<number>(S).fill(-1);
  const maxI = new Array<number>(S).fill(-1);
  const nullI = new Array<number>(S).fill(-1);
  let lastOutNull = false;
  const isNullRow = (i: number) => cols.every((c) => c[i] === null);

  const flush = () => {
    for (let s = 0; s < S; s++) {
      if (minI[s] >= 0) keep.push(minI[s], maxI[s]);
      if (nullI[s] >= 0) keep.push(nullI[s]);
    }
    keep.sort((a, b) => a - b);
    let prev = -1;
    for (const key of keep) {
      if (key === prev) continue;
      prev = key;
      const r: ChartRow = Number.isInteger(key)
        ? {
            ts: t.ts[key],
            mq137: t.mq137[key],
            mq136: t.mq136[key],
            mq4: t.mq4[key],
            temp: t.temp[key],
            hum: t.hum[key],
          }
        : gapRow(t.ts[key - 0.5] + 1);
      const isNull = SERIES_KEYS.every((k) => r[k] === null);
      // satu baris null per deret null beruntun (lintas kolom)
      if (isNull && lastOutNull) continue;
      lastOutNull = isNull;
      out.push(r);
    }
    keep = [];
    minI.fill(-1);
    maxI.fill(-1);
    nullI.fill(-1);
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
    for (let s = 0; s < S; s++) {
      const v = cols[s][i];
      if (v === null) {
        if (nullI[s] < 0) nullI[s] = i;
        continue;
      }
      allNull = false;
      if (minI[s] < 0 || v < minV[s]) { minV[s] = v; minI[s] = i; }
      if (maxI[s] < 0 || v > maxV[s]) { maxV[s] = v; maxI[s] = i; }
    }
    // null: cukup baris pertama deret; nyata: pertama sesudah deret null
    if (allNull ? !prevNull : prevNull) keep.push(i);
    prevNull = allNull;
    // baris terakhir kolom; baris berikutnya bisa berupa gap sintetis (ts + 1)
    gapBefore = i + 1 < n && t.ts[i + 1] - t.ts[i] > gapMs;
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
  const t: SeriesBuffer = {
    ts: rows.map((r) => r.ts),
    mq137: rows.map((r) => r.mq137),
    mq136: rows.map((r) => r.mq136),
    mq4: rows.map((r) => r.mq4),
    temp: rows.map((r) => r.temp),
    hum: rows.map((r) => r.hum),
  };
  return m4(t, binMs, Infinity);
}

export function binMsFor(rangeMs: number, plotWidthPx: number): number {
  return Math.ceil(rangeMs / Math.max(plotWidthPx, 1) / STEP_MS) * STEP_MS;
}

/**
 * Trim ke jendela, sisipkan gap, lalu M4 per piksel. Decimation dilewati
 * bila baris ≤ 2 × lebar plot; hasilnya setara decimate(insertGaps(rows)).
 * `stepMs` (bawaan 0,5 dtk) adalah langkah bucket data; menentukan ambang gap.
 */
export function toChartRows(
  buf: SeriesBuffer,
  window: { fromMs: number; toMs: number; plotWidthPx: number; stepMs?: number },
): ChartRow[] {
  const gapMs = gapMsFor(window.stepMs ?? STEP_MS);
  const t = trimBuffer(buf, window.fromMs, window.toMs);
  const n = t.ts.length;
  if (n > 2 * window.plotWidthPx) {
    const binMs = binMsFor(window.toMs - window.fromMs, window.plotWidthPx);
    return m4(t, binMs, gapMs);
  }
  const rows: ChartRow[] = new Array(n);
  for (let k = 0; k < n; k++) {
    rows[k] = {
      ts: t.ts[k],
      mq137: t.mq137[k],
      mq136: t.mq136[k],
      mq4: t.mq4[k],
      temp: t.temp[k],
      hum: t.hum[k],
    };
  }
  return insertGaps(rows, gapMs);
}

export * from "./chart-axis.ts";
