/**
 * Pembacaan satu sesi pengujian sebagai baris grafik multi-sensor, dengan sumbu
 * waktu dihitung dari awal sesi. Modul murni (tanpa React).
 */

import { gapThresholdMs } from "./sensor-series.ts";
import { STEP_MS } from "./series.ts";

/** Lama fase baseline (sama dengan penandaan di server). */
export const BASELINE_MS = 120_000;

export const SESSION_SENSORS = ["mq137", "mq136", "mq4", "temperature", "humidity"] as const;
export type SessionSensor = (typeof SESSION_SENSORS)[number];

export type SessionReading = { measuredAt: string } & Record<SessionSensor, number | null>;
export type SessionRow = { ts: number } & Record<SessionSensor, number | null>;

/**
 * Baris berurutan waktu; waktu kembar digabung. Jeda yang lebar (alat tidak
 * mengirim) disisipi baris kosong agar garis putus, bukan dijembatani.
 */
export function sessionRows(readings: readonly SessionReading[]): SessionRow[] {
  const sorted = readings
    .map((r) => ({ ...pick(r), ts: Date.parse(r.measuredAt) }))
    .filter((row) => Number.isFinite(row.ts))
    .sort((a, b) => a.ts - b.ts);
  const rows: SessionRow[] = [];
  for (const row of sorted) {
    const last = rows.at(-1);
    if (last?.ts !== row.ts) rows.push(row);
    else for (const key of SESSION_SENSORS) last[key] = row[key] ?? last[key];
  }
  const limit = gapThresholdMs(rows.map((row) => row.ts), STEP_MS);
  return rows.flatMap((row, i) => {
    const previous = rows[i - 1];
    if (!previous || row.ts - previous.ts <= limit) return [row];
    return [{ ts: (previous.ts + row.ts) / 2, ...pick(null) }, row];
  });
}

const pick = (r: SessionReading | null): Record<SessionSensor, number | null> => ({
  mq137: r?.mq137 ?? null,
  mq136: r?.mq136 ?? null,
  mq4: r?.mq4 ?? null,
  temperature: r?.temperature ?? null,
  humidity: r?.humidity ?? null,
});

/** Titik tanpa tetangga berisi tidak punya garis, jadi digambar sebagai titik. */
export function isLone(rows: readonly SessionRow[], index: number, key: SessionSensor): boolean {
  return rows[index]?.[key] != null && rows[index - 1]?.[key] == null && rows[index + 1]?.[key] == null;
}

/** Langkah detik yang mudah dibaca untuk label sumbu waktu. */
const STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 150, 300, 600, 900, 1800, 3600, 7200, 21600, 43200, 86400];

/** Tick (detik sejak awal sesi) di rentang tampilan, paling banyak `maxIntervals` ruas. */
export function elapsedTicks(fromSec: number, toSec: number, maxIntervals: number): number[] {
  const step = STEPS.find((s) => (toSec - fromSec) / s <= maxIntervals) ?? STEPS[STEPS.length - 1];
  const ticks: number[] = [];
  for (let t = Math.ceil(fromSec / step) * step; t <= toSec; t += step) ticks.push(t);
  return ticks;
}
