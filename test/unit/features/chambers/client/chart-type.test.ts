/** Jenis grafik sensor: daftar, penguraian, baseline, kolom rentang, dan ruang kosong kanan. */

import assert from "node:assert/strict";
import test from "node:test";
import {
  CHART_TYPES,
  CHART_TYPE_GROUPS,
  DEFAULT_CHART_TYPE,
  barSizePx,
  baselineSplit,
  futureHeadroomMs,
  needsZeroBase,
  parseChartType,
  showsMarkers,
  toRangeBins,
} from "../../../../../src/features/chambers/client/chart-type.ts";

test("jenis grafik: semua jenis ada di tepat satu kelompok, urutan tetap", () => {
  const grouped = CHART_TYPE_GROUPS.flat();
  assert.deepEqual([...grouped].sort(), [...CHART_TYPES].sort());
  assert.equal(new Set(grouped).size, grouped.length);
  assert.equal(DEFAULT_CHART_TYPE, "area");
});

test("parseChartType: nilai tersimpan yang tidak dikenal kembali ke bawaan", () => {
  assert.equal(parseChartType("step"), "step");
  assert.equal(parseChartType("candles"), DEFAULT_CHART_TYPE);
  assert.equal(parseChartType(null), DEFAULT_CHART_TYPE);
  assert.equal(parseChartType(undefined), DEFAULT_CHART_TYPE);
});

test("kolom wajib berawal dari nol (kolom terpotong menyesatkan); jenis lain tidak", () => {
  assert.equal(needsZeroBase("columns"), true);
  for (const type of CHART_TYPES.filter((t) => t !== "columns")) assert.equal(needsZeroBase(type), false);
});

test("penanda titik hanya untuk jenis bergaris penanda dan bila titik tidak terlalu rapat", () => {
  assert.equal(showsMarkers("lineMarkers", 50, 600), true);
  assert.equal(showsMarkers("lineMarkers", 5000, 600), false);
  assert.equal(showsMarkers("line", 10, 600), false);
});

test("lebar kolom: 70 % dari jarak titik, antara 1 dan 24 px", () => {
  assert.equal(barSizePx(600, 30), 14);
  assert.equal(barSizePx(600, 3), 24);
  assert.equal(barSizePx(300, 3000), 1);
  assert.equal(barSizePx(300, 0), 24);
});

test("baseline: nilai dipisah di atas/di bawah dasar, titik potong disisipkan", () => {
  const out = baselineSplit(
    [
      { ts: 0, value: 8 },
      { ts: 1000, value: 12 },
      { ts: 2000, value: 12 },
    ],
    10,
  );
  // 8 → 12 melewati 10 di tengah: satu titik potong di ts 500.
  assert.deepEqual(
    out.map((p) => p.ts),
    [0, 500, 1000, 2000],
  );
  assert.deepEqual(
    out.map((p) => [p.above, p.below]),
    [
      [10, 8],
      [10, 10],
      [12, 10],
      [12, 10],
    ],
  );
});

test("baseline: titik putus (null) tetap putus dan tidak diberi titik potong", () => {
  const out = baselineSplit(
    [
      { ts: 0, value: 5 },
      { ts: 1, value: null },
      { ts: 2, value: 15 },
    ],
    10,
  );
  assert.equal(out.length, 3);
  assert.deepEqual([out[1].above, out[1].below, out[1].value], [null, null, null]);
});

test("kolom rentang: min dan maks per kolom waktu, hanya kolom berisi, null dilewati", () => {
  const points = [
    { ts: 0, value: 5 },
    { ts: 400, value: 9 },
    { ts: 900, value: 7 },
    { ts: 1500, value: null },
    { ts: 2100, value: 3 },
    { ts: 2300, value: 4 },
  ];
  const bins = toRangeBins(points, 0, 3000, 3); // lebar kolom 1000 ms
  assert.deepEqual(
    bins.map((b) => [b.low, b.high]),
    [
      [5, 9],
      [3, 4],
    ],
  );
  assert.ok(bins.every((b) => b.ts >= 0 && b.ts <= 3000));
  assert.deepEqual(toRangeBins([], 0, 3000, 3), []);
});

test("ruang kosong kanan: sebagian kecil dari rentang, kelipatan langkah bucket", () => {
  assert.equal(futureHeadroomMs({ spanMs: 0, stepMs: 500 }), 0);
  assert.equal(futureHeadroomMs({ spanMs: 900_000, stepMs: 0 }), 0);
  const room = futureHeadroomMs({ spanMs: 900_000, stepMs: 500 });
  assert.ok(room > 0 && room <= 900_000 * 0.2, `${room}`);
  assert.equal(room % 500, 0);
  // Rentang sangat pendek tetap punya ruang yang terlihat (minimal 8 langkah).
  assert.ok(futureHeadroomMs({ spanMs: 10_000, stepMs: 500 }) >= 8 * 500);
});
