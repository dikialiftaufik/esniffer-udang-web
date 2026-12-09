/**
 * Pembaruan ringkasan rentang dari tick SSE dan jadwal pengambilannya. Modul
 * murni (tanpa React): ringkasan dari server hanya setua selang pengambilan,
 * tick menutup selisihnya agar kartu bergerak sebagai data masuk.
 */

import { serverNowMs } from "../../../client/client-clock.ts";
import type { MetricSummary, RangeSummary } from "../../../shared/telemetry/summary.ts";
import type { StreamTick } from "../hooks/useChamberStream.ts";
import { SERIES_KEYS, tickPoint } from "./series.ts";

/**
 * Tick yang waktu ukurnya lebih dari ini di depan jam server dianggap jam alat
 * melenceng dan dibuang: tanpa batas ini satu tick masa depan menggeser
 * `summary.to` jauh ke depan dan semua tick normal sesudahnya ditolak.
 */
export const FUTURE_SLACK_MS = 60_000;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/**
 * Selang pengambilan ringkasan menurut panjang rentang. Rentang panjang dihitung
 * dari jutaan baris (±4 dtk per 2 juta), jadi dijarangkan: 2 dtk (≤ 1 jam),
 * 10 dtk (≤ 1 hari), 60 dtk (≤ 7 hari), selebihnya 300 dtk.
 */
export function pollMsFor(durationMs: number): number {
  if (durationMs <= HOUR) return 2_000;
  if (durationMs <= DAY) return 10_000;
  if (durationMs <= 7 * DAY) return 60_000;
  return 300_000;
}

/** Satu nilai baru ditambahkan ke statistik satu metrik. */
function withValue(m: MetricSummary, value: number, at: string): MetricSummary {
  const point = { value, at };
  return {
    count: m.count + 1,
    first: m.first ?? point,
    last: point,
    // Seri sama: kemunculan paling awal tetap, sesuai perhitungan server.
    min: m.min && m.min.value <= value ? m.min : point,
    max: m.max && m.max.value >= value ? m.max : point,
    avg: m.avg === null ? value : (m.avg * m.count + value) / (m.count + 1),
  };
}

/**
 * Menambahkan satu tick ke ringkasan: `last/min/max/avg/count` tiap metrik,
 * `rows`, dan batas akhir `to`. Tick yang tidak lebih baru dari `summary.to`,
 * atau waktu ukurnya tidak diketahui atau terlalu jauh di depan `nowMs` (jam
 * server, lebih dari `FUTURE_SLACK_MS`), mengembalikan objek yang sama. Nilai null
 * atau berkualitas bukan OK tidak masuk statistik metriknya, tetapi barisnya
 * tetap dihitung (sama dengan server). `mq137Median30s` tidak berubah: median
 * hanya bisa dihitung dari baris mentah di server.
 */
export function applyTick(
  summary: RangeSummary,
  tick: StreamTick,
  nowMs: number = serverNowMs(),
): RangeSummary {
  const point = tickPoint(tick);
  if (!point || !(point.ts > Date.parse(summary.to))) return summary;
  if (point.ts > nowMs + FUTURE_SLACK_MS) return summary;
  const at = new Date(point.ts).toISOString();
  const metrics = { ...summary.metrics };
  for (const key of SERIES_KEYS) {
    const value = point[key];
    if (value !== null) metrics[key] = withValue(metrics[key], value, at);
  }
  return { ...summary, to: at, rows: summary.rows + 1, metrics };
}
