/**
 * Deret satu sensor untuk grafik: hanya titik nyata, ambang putus mengikuti
 * irama alat, dan titik tunggal tetap tampak.
 */

import assert from "node:assert/strict";
import test from "node:test";
import {
  gapThresholdMs,
  isolatedPoints,
  isolatedTs,
  nearestRow,
  toSensorPoints,
} from "../../../../../src/features/chambers/client/sensor-series.ts";
import * as ext from "../../../../../src/features/chambers/client/sensor-series.ts";
import type { SeriesBuffer } from "../../../../../src/features/chambers/client/series.ts";

const T0 = Date.UTC(2026, 11, 16, 14, 0, 0);

/** Buffer sintetis: gas tiap `gasMs`, suhu tiap `tempMs` (selain itu null). */
function buffer(a: { durationMs: number; gasMs?: number; tempMs?: number; stepMs?: number; skip?: (ts: number) => boolean }): SeriesBuffer {
  const step = a.stepMs ?? 500;
  const gasMs = a.gasMs ?? 500;
  const tempMs = a.tempMs ?? 2000;
  const out: SeriesBuffer = { ts: [], mq137: [], mq136: [], mq4: [], temp: [], hum: [] };
  for (let ts = T0; ts <= T0 + a.durationMs; ts += step) {
    if (a.skip?.(ts)) continue;
    const gas = (ts - T0) % gasMs === 0;
    const temp = (ts - T0) % tempMs === 0;
    out.ts.push(ts);
    out.mq137.push(gas ? 100 + ((ts - T0) / step) % 7 : null);
    out.mq136.push(gas ? 900 : null);
    out.mq4.push(gas ? 600 : null);
    out.temp.push(temp ? 26 + ((ts - T0) / tempMs) % 3 : null);
    out.hum.push(temp ? 58 : null);
  }
  return out;
}

const win = (durationMs: number, plotWidthPx = 600) => ({
  fromMs: T0,
  toMs: T0 + durationMs,
  plotWidthPx,
  stepMs: 500,
});

test("suhu tiap 2 dtk di bucket 0,5 dtk tersambung jadi satu garis tanpa lubang", () => {
  const buf = buffer({ durationMs: 60_000 });
  const points = toSensorPoints(buf, "temp", win(60_000));
  assert.equal(points.length, 31);
  assert.ok(points.every((p) => p.value !== null));
  assert.equal(isolatedTs(points).size, 0);
});

test("irama 2,5 dtk (lebih besar dari ambang lama 2 dtk) tidak memutus garis", () => {
  const buf = buffer({ durationMs: 60_000, stepMs: 500, gasMs: 2500, tempMs: 2500 });
  const points = toSensorPoints(buf, "mq137", win(60_000));
  assert.ok(points.length > 10);
  assert.ok(points.every((p) => p.value !== null));
});

test("alat mati 30 dtk memutus garis tepat sekali", () => {
  const buf = buffer({ durationMs: 90_000, skip: (ts) => ts > T0 + 20_000 && ts < T0 + 50_000 });
  const points = toSensorPoints(buf, "mq137", win(90_000));
  assert.equal(points.filter((p) => p.value === null).length, 1);
  const marker = points.findIndex((p) => p.value === null);
  assert.ok(marker > 0 && marker < points.length - 1);
  assert.ok(points[marker].ts > points[marker - 1].ts && points[marker].ts < points[marker + 1].ts);
});

test("tidak ada titik nyata yang hilang bila jumlah titik ≤ 2 × lebar plot", () => {
  const buf = buffer({ durationMs: 60_000 });
  const points = toSensorPoints(buf, "mq137", win(60_000, 600));
  const real = buf.ts.filter((_, i) => buf.mq137[i] !== null);
  const got = new Set(points.filter((p) => p.value !== null).map((p) => p.ts));
  assert.equal(got.size, real.length);
  for (const ts of real) assert.ok(got.has(ts));
});

test("M4: min dan maks global bertahan, jumlah titik dibatasi, tanpa putus palsu", () => {
  const n = 20_000;
  const buf: SeriesBuffer = { ts: [], mq137: [], mq136: [], mq4: [], temp: [], hum: [] };
  for (let i = 0; i < n; i++) {
    buf.ts.push(T0 + i * 500);
    buf.mq137.push(i === 7_777 ? 999 : i === 13_131 ? -5 : 100 + (i % 11));
    buf.mq136.push(null);
    buf.mq4.push(null);
    buf.temp.push(null);
    buf.hum.push(null);
  }
  const span = n * 500;
  const points = toSensorPoints(buf, "mq137", { fromMs: T0, toMs: T0 + span, plotWidthPx: 300, stepMs: 500 });
  const values = points.map((p) => p.value).filter((v): v is number => v !== null);
  assert.ok(values.includes(999) && values.includes(-5));
  assert.ok(points.length <= 4 * 300 + 8, `${points.length}`);
  assert.equal(points.filter((p) => p.value === null).length, 0);
});

test("satu titik tunggal tetap keluar; sensor tanpa data → kosong", () => {
  const one: SeriesBuffer = { ts: [T0], mq137: [105], mq136: [null], mq4: [null], temp: [null], hum: [null] };
  const points = toSensorPoints(one, "mq137", win(10_000));
  assert.deepEqual(points, [{ ts: T0, value: 105 }]);
  assert.equal(isolatedTs(points).size, 1);
  assert.deepEqual(toSensorPoints(one, "hum", win(10_000)), []);
  const empty: SeriesBuffer = { ts: [], mq137: [], mq136: [], mq4: [], temp: [], hum: [] };
  assert.deepEqual(toSensorPoints(empty, "mq137", win(1000)), []);
});

test("hanya titik di dalam jendela (viewport) yang dipakai", () => {
  const buf = buffer({ durationMs: 60_000 });
  const points = toSensorPoints(buf, "mq137", { fromMs: T0 + 10_000, toMs: T0 + 20_000, plotWidthPx: 600, stepMs: 500 });
  assert.ok(points.length > 0);
  assert.ok(points.every((p) => p.ts >= T0 + 10_000 && p.ts <= T0 + 20_000));
});

test("ambang putus: mengikuti irama, dibatasi agar gangguan sungguhan tetap memutus", () => {
  assert.equal(gapThresholdMs([], 500), 2000);
  const slow = Array.from({ length: 20 }, (_, i) => i * 2500);
  assert.equal(gapThresholdMs(slow, 500), 7500);
  const veryslow = Array.from({ length: 20 }, (_, i) => i * 120_000);
  assert.ok(gapThresholdMs(veryslow, 500) <= 60_000);
  assert.equal(gapThresholdMs(Array.from({ length: 20 }, (_, i) => i * 5000), 5000), 20_000);
});

test("ekstrem tampilan: min dan maks dari titik nyata, null diabaikan", () => {
  const { viewExtremes } = ext;
  assert.deepEqual(viewExtremes([]), { min: null, max: null });
  const got = viewExtremes([
    { ts: 1, value: 5 },
    { ts: 2, value: null },
    { ts: 3, value: 9 },
    { ts: 4, value: 2 },
  ]);
  assert.deepEqual(got, { min: { ts: 4, value: 2 }, max: { ts: 3, value: 9 } });
});

test("baris terdekat: dalam toleransi; di luar → null; buffer kosong → null", () => {
  const buf = buffer({ durationMs: 10_000 });
  const row = nearestRow(buf, T0 + 1_100, 1000);
  assert.ok(row);
  assert.equal(row.ts, T0 + 1_000);
  assert.equal(nearestRow(buf, T0 + 60_000, 1000), null);
  assert.equal(nearestRow({ ts: [], mq137: [], mq136: [], mq4: [], temp: [], hum: [] }, T0, 1000), null);
});

test("isolatedPoints mengembalikan titik terisolasi dan menghormati batas", () => {
  const points = [
    { ts: 1, value: 5 },
    { ts: 2, value: null },
    { ts: 3, value: 7 },
    { ts: 4, value: null },
    { ts: 5, value: 9 },
  ];
  assert.deepEqual(isolatedPoints(points, 10), [
    { ts: 1, value: 5 },
    { ts: 3, value: 7 },
    { ts: 5, value: 9 },
  ]);
  assert.equal(isolatedPoints(points, 2).length, 2);
  assert.deepEqual(isolatedPoints([{ ts: 1, value: 1 }, { ts: 2, value: 2 }], 10), []);
});
