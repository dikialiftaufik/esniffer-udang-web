/**
 * Kerapatan data grafik: menjelaskan mengapa tooltip melangkah 1 dtk walau
 * grafik diminta pada bucket 0,5 dtk.
 */

import assert from "node:assert/strict";
import test from "node:test";
import {
  formatSampleInterval,
  sampleIntervalMs,
} from "../../../../../src/features/chambers/client/cadence.ts";

test("sampleIntervalMs: data 0,5 dtk menghasilkan 500 ms", () => {
  const ts = Array.from({ length: 120 }, (_, i) => i * 500);
  assert.equal(sampleIntervalMs(ts, 0, 120 * 500), 500);
});

test("sampleIntervalMs: data 1 dtk menghasilkan 1000 ms", () => {
  const ts = Array.from({ length: 60 }, (_, i) => i * 1000);
  assert.equal(sampleIntervalMs(ts, 0, 60_000), 1000);
});

test("sampleIntervalMs: jeda panjang tidak menggeser median", () => {
  // 10 pembacaan 0,5 dtk, lalu alat berhenti 30 dtk, lalu 10 pembacaan lagi.
  const first = Array.from({ length: 10 }, (_, i) => i * 500);
  const second = Array.from({ length: 10 }, (_, i) => 30_000 + i * 500);
  const ts = [...first, ...second];
  assert.equal(sampleIntervalMs(ts, 0, 60_000), 500);
});

test("sampleIntervalMs: hanya menghitung timestamp di dalam jendela", () => {
  const ts = [0, 500, 1000, 20_000, 20_500];
  assert.equal(sampleIntervalMs(ts, 10_000, 30_000), 500);
  assert.equal(sampleIntervalMs(ts, 0, 1000), 500);
});

test("sampleIntervalMs: kurang dari dua pembacaan atau timestamp kembar → null", () => {
  assert.equal(sampleIntervalMs([], 0, 1000), null);
  assert.equal(sampleIntervalMs([500], 0, 1000), null);
  assert.equal(sampleIntervalMs([500, 500], 0, 1000), null);
});

test("formatSampleInterval memakai koma desimal Indonesia", () => {
  assert.equal(formatSampleInterval(500), "0,5 dtk");
  assert.equal(formatSampleInterval(1000), "1,0 dtk");
  assert.equal(formatSampleInterval(250), "0,3 dtk");
  assert.equal(formatSampleInterval(12_000), "12 dtk");
  assert.equal(formatSampleInterval(null), null);
  assert.equal(formatSampleInterval(0), null);
  assert.equal(formatSampleInterval(Number.NaN), null);
});
