/**
 * Pengujian buffer kolom 0,5 dtk dan decimation M4 untuk grafik sensor.
 */

import assert from "node:assert/strict";
import test from "node:test";
import {
  AXIS_STEP_MS,
  analyzeChartRows,
  axisTicks,
  binMsFor,
  decimate,
  decodeColumns,
  formatAxisTick,
  formatTooltipLabel,
  formatTooltipTimestamp,
  insertGaps,
  mergeBuffers,
  tickToBuffer,
  toChartRows,
  type ChartRow,
  type SeriesBuffer,
} from "../../../../../src/features/chambers/client/series.ts";
import type { StreamTick } from "../../../../../src/features/chambers/hooks/useChamberStream.ts";

const row = (ts: number, v: number | null = 1): ChartRow => ({
  ts,
  mq137: v,
  mq136: v,
  mq4: v,
});

function bufOf(pairs: [number, number | null][]): SeriesBuffer {
  return {
    ts: pairs.map(([t]) => t),
    mq137: pairs.map(([, v]) => v),
    mq136: pairs.map(([, v]) => v),
    mq4: pairs.map(([, v]) => v),
  };
}

function bufFromRows(rows: ChartRow[]): SeriesBuffer {
  return {
    ts: rows.map((r) => r.ts),
    mq137: rows.map((r) => r.mq137),
    mq136: rows.map((r) => r.mq136),
    mq4: rows.map((r) => r.mq4),
  };
}

function fakeTick(measuredAt: string, v: number): StreamTick {
  const cell = (value: number) => ({ value, unit: "raw", quality: "OK" });
  return {
    historySequence: "1",
    device: { id: "d", mqttDeviceId: "m", name: "n" },
    measuredAt,
    receivedAt: measuredAt,
    measurementTimeQuality: "SYNCED",
    values: {
      temperatureC: cell(0),
      humidityPercent: cell(0),
      mq137Raw: cell(v),
      mq136Raw: cell(v),
      mq4Raw: cell(v),
    },
  };
}

test("decodeColumns: indeks bin menjadi ts epoch ms, null tetap null", () => {
  const buf = decodeColumns({
    startMs: 1_000_000,
    stepMs: 500,
    i: [0, 3],
    mq137Raw: [10, null],
    mq136Raw: [1, 2],
    mq4Raw: [3, 4],
  });
  assert.deepEqual(buf.ts, [1_000_000, 1_001_500]);
  assert.deepEqual(buf.mq137, [10, null]);
});

test("tickToBuffer: measuredAt .487 disnap ke bin .000", () => {
  const buf = tickToBuffer(fakeTick("2026-12-08T03:15:30.487Z", 7));
  assert.deepEqual(buf.ts, [Date.parse("2026-12-08T03:15:30.000Z")]);
});

test("tickToBuffer: tanggal tak valid menghasilkan buffer kosong", () => {
  assert.deepEqual(tickToBuffer(fakeTick("bukan-tanggal", 7)).ts, []);
});

test("mergeBuffers: ts sama ditimpa incoming, tidak ganda, urut naik", () => {
  const out = mergeBuffers(
    bufOf([[0, 1], [500, 1]]),
    bufOf([[500, 9], [1500, 2], [1000, 3]]),
  );
  assert.deepEqual(out.ts, [0, 500, 1000, 1500]);
  assert.deepEqual(out.mq137, [1, 9, 3, 2]);
});

test("mergeBuffers: jalur cepat menambah di ujung", () => {
  const out = mergeBuffers(bufOf([[0, 1]]), bufOf([[500, 2], [1000, 3]]));
  assert.deepEqual(out.ts, [0, 500, 1000]);
  assert.deepEqual(out.mq4, [1, 2, 3]);
});

test("insertGaps jitter: jarak 1,5 dtk tidak memutus garis", () => {
  assert.equal(insertGaps([row(0), row(1500), row(2000)]).length, 3);
});

test("insertGaps offline: jarak 10 dtk menyisipkan satu baris null", () => {
  const out = insertGaps([row(0), row(10_000)]);
  assert.equal(out.length, 3);
  assert.equal(out[1].mq137, null);
  assert.equal(out[1].ts, 1);
});

test("decimate spike: satu lonjakan di antara 120 pembacaan tetap ada", () => {
  const rows = Array.from({ length: 120 }, (_, n) =>
    row(n * 500, n === 57 ? 4000 : 100),
  );
  const out = decimate(rows, 60_000);
  assert.ok(out.some((r) => r.mq137 === 4000));
  assert.ok(out.length <= 12); // satu kolom: first, last, min/max × 3 sensor
});

test("decimate mempertahankan baris null penanda gap", () => {
  const out = decimate(
    insertGaps([row(0), row(500), row(30_000), row(30_500)]),
    60_000,
  );
  assert.ok(out.some((r) => r.mq137 === null));
});

test("decimate stabil saat jendela bergeser 0,5 dtk: kolom yang sama menghasilkan baris yang sama", () => {
  const rows = Array.from({ length: 2000 }, (_, n) =>
    row(n * 500, Math.sin(n) * 100),
  );
  const a = toChartRows(bufFromRows(rows), {
    fromMs: 0,
    toMs: 999_500,
    plotWidthPx: 100,
  });
  const b = toChartRows(bufFromRows(rows), {
    fromMs: 500,
    toMs: 1_000_000,
    plotWidthPx: 100,
  });
  const mid = (xs: ChartRow[]) =>
    xs.filter((r) => r.ts >= 100_000 && r.ts < 900_000);
  assert.deepEqual(mid(a), mid(b));
});

test("toChartRows tanpa decimation bila baris ≤ 2 × lebar plot", () => {
  const rows = Array.from({ length: 60 }, (_, n) => row(n * 500));
  assert.equal(
    toChartRows(bufFromRows(rows), {
      fromMs: 0,
      toMs: 30_000,
      plotWidthPx: 800,
    }).length,
    60,
  );
});

test("binMsFor: 24 jam di 1440 px → 60 dtk; 30 dtk di 800 px → 500 ms", () => {
  assert.equal(binMsFor(86_400_000, 1440), 60_000);
  assert.equal(binMsFor(30_000, 800), 500);
});

test("formatTooltipLabel & formatAxisTick", () => {
  const ts = Date.parse("2026-12-08T03:15:30.500Z");
  assert.equal(formatTooltipLabel(ts), "10:15:30.5 WIB");
  assert.equal(formatAxisTick(ts, 15 * 60_000), "10:15:30");
  assert.equal(formatAxisTick(ts, 3_600_000), "10:15");
});

function gappyRows(): ChartRow[] {
  const rows: ChartRow[] = [];
  let t = 0;
  for (let k = 0; k < 6000; k++) {
    t += k % 700 === 0 ? 5000 + (k % 3) * 20_000 : 500;
    const nullRow = k % 331 === 0;
    rows.push({
      ts: t,
      mq137: nullRow ? null : Math.sin(k) * 100,
      mq136: nullRow ? null : k % 7,
      mq4: nullRow ? null : k % 5,
    });
  }
  return rows;
}

test("toChartRows setara decimate(insertGaps) pada data bergap dan baris null", () => {
  const rows = gappyRows();
  const toMs = rows[rows.length - 1].ts;
  const w = { fromMs: 0, toMs, plotWidthPx: 100 };
  assert.ok(rows.length > 2 * w.plotWidthPx);
  assert.deepEqual(
    toChartRows(bufFromRows(rows), w),
    decimate(insertGaps(rows), binMsFor(toMs, 100)),
  );
});

test("toChartRows mempertahankan penanda gap saat decimation berlaku", () => {
  const rows = Array.from({ length: 400 }, (_, n) => row(n * 500 + (n >= 200 ? 100_000 : 0)));
  const out = toChartRows(bufFromRows(rows), {
    fromMs: 0,
    toMs: 400_000,
    plotWidthPx: 50,
  });
  assert.ok(rows.length > 100);
  assert.ok(out.length < rows.length);
  assert.ok(out.some((r) => r.mq137 === null && r.ts === 199 * 500 + 1));
});

test("toChartRows: 172.800 baris semua-null di 1400 px diringkas ≤ 1 baris per kolom, garis tetap putus", () => {
  const n = 172_800;
  const nulls: SeriesBuffer = {
    ts: Array.from({ length: n }, (_, k) => k * 500),
    mq137: new Array(n).fill(null),
    mq136: new Array(n).fill(null),
    mq4: new Array(n).fill(null),
  };
  const out = toChartRows(nulls, { fromMs: 0, toMs: n * 500, plotWidthPx: 1400 });
  assert.ok(out.length <= 1400 + 4, `panjang ${out.length}`);
  assert.ok(out.some((r) => r.mq137 === null && r.mq136 === null && r.mq4 === null));
});

test("decimate: kolom campuran dengan deret semua-null tetap menyimpan satu null + first/last/min/max nilai nyata", () => {
  const vals: (number | null)[] = [5, 9, 1, 7, null, null, null, null, null, null, 3, 8, 2];
  const rows = vals.map((v, k) => row(k * 500, v));
  const out = decimate(rows, 100_000);
  const nulls = out.filter((r) => r.mq137 === null);
  assert.equal(nulls.length, 1);
  const kept = out.filter((r) => r.mq137 !== null).map((r) => r.mq137);
  for (const v of [5, 9, 1, 2]) assert.ok(kept.includes(v), `nilai ${v} hilang`);
  assert.deepEqual(
    toChartRows(bufFromRows(rows), { fromMs: 0, toMs: 100_000, plotWidthPx: 2 }),
    out,
  );
});

test("toChartRows menyimpan pembacaan nyata terakhir sebelum gap", () => {
  // satu kolom 200 dtk; 6 bukan first/last/min/max kolom, tapi terakhir sebelum gap
  const vals = [5, 9, 1, 7, 6];
  const rows = [
    ...vals.map((v, k) => row(k * 500, v)),
    ...Array.from({ length: 10 }, (_, k) => row(50_000 + k * 500, 4)),
  ];
  const w = { fromMs: 0, toMs: 400_000, plotWidthPx: 2 };
  const out = toChartRows(bufFromRows(rows), w);
  assert.ok(out.some((r) => r.ts === 2000 && r.mq137 === 6));
  assert.deepEqual(out, decimate(insertGaps(rows), binMsFor(400_000, 2)));
});

test("axisTicks 24 jam: kelipatan 3 jam WIB (00/03/06…), di dalam batas dan naik", () => {
  const from = Date.parse("2026-12-07T05:17:00Z");
  const to = from + 86_400_000;
  const ticks = axisTicks(from, to, AXIS_STEP_MS["24h"]);
  assert.equal(ticks.length, 8);
  for (const t of ticks) {
    assert.ok(t >= from && t <= to);
    const wibHour = new Date(t + 7 * 3_600_000).getUTCHours();
    assert.equal(wibHour % 3, 0);
    assert.equal(t % 3_600_000, 0);
  }
  for (let k = 1; k < ticks.length; k++) assert.ok(ticks[k] > ticks[k - 1]);
  assert.equal(formatAxisTick(ticks[0], 86_400_000), "15:00");
});

test("axisTicks 30 dtk: kelipatan 5 dtk, batas inklusif", () => {
  const from = 1_000_002_500;
  const ticks = axisTicks(from, from + 30_000, AXIS_STEP_MS["30s"]);
  assert.equal(ticks[0], 1_000_005_000);
  assert.ok(ticks.every((t) => t % 5000 === 0 && t >= from && t <= from + 30_000));
  assert.equal(ticks.length, 6);
  assert.deepEqual(axisTicks(0, 10_000, 5000), [0, 5000, 10_000]);
});

test("analyzeChartRows: titik tanpa tetangga ditandai terisolasi, nilai berurutan tidak", () => {
  const rows: ChartRow[] = [
    { ts: 0, mq137: null, mq136: null, mq4: null },
    { ts: 500, mq137: 450, mq136: null, mq4: 300 },
    { ts: 1000, mq137: null, mq136: null, mq4: null },
    { ts: 1500, mq137: 460, mq136: null, mq4: 310 },
    { ts: 2000, mq137: 470, mq136: null, mq4: 320 },
    { ts: 2500, mq137: null, mq136: null, mq4: null },
    { ts: 3000, mq137: 480, mq136: null, mq4: 330 },
  ];
  const { isolated, counts } = analyzeChartRows(rows);
  // 500 dan 3000 diapit baris null sehingga wajib diberi marker; 1500 & 2000 bersambung.
  assert.deepEqual([...isolated.mq137].sort((a, b) => a - b), [500, 3000]);
  assert.deepEqual([...isolated.mq4].sort((a, b) => a - b), [500, 3000]);
  assert.equal(counts.mq137, 4);
  assert.equal(counts.mq137, counts.mq4);
  assert.equal(isolated.mq136.size, 0);
  assert.equal(counts.mq136, 0);
});

test("analyzeChartRows: deret rapat tidak menandai satu titik pun", () => {
  const rows = Array.from({ length: 120 }, (_, n) => row(n * 500, 400 + n));
  const { isolated, counts } = analyzeChartRows(rows);
  assert.equal(isolated.mq137.size, 0);
  assert.equal(counts.mq137, 120);
});

test("analyzeChartRows: jendela semua-null tidak punya nilai & tidak ada marker", () => {
  const rows = Array.from({ length: 40 }, (_, n) => row(n * 500, null));
  const { isolated, counts } = analyzeChartRows(rows);
  assert.equal(counts.mq137 + counts.mq136 + counts.mq4, 0);
  assert.equal(isolated.mq137.size + isolated.mq136.size + isolated.mq4.size, 0);
});

test("analyzeChartRows: satu pembacaan tunggal di jendela tetap ditandai", () => {
  const rows = [row(0, null), row(500, 512), row(1000, null)];
  const { isolated, counts } = analyzeChartRows(rows);
  assert.deepEqual([...isolated.mq137], [500]);
  assert.equal(counts.mq137, 1);
});

test("formatTooltipTimestamp: tanggal WIB + persepuluh detik (data 0,5 dtk)", () => {
  assert.equal(
    formatTooltipTimestamp(Date.parse("2026-12-08T07:01:21.500Z")),
    "08/12/2026 14:01:21.5 WIB",
  );
  assert.equal(
    formatTooltipTimestamp(Date.parse("2026-12-08T16:59:59.900Z")),
    "08/12/2026 23:59:59.9 WIB",
  );
});
