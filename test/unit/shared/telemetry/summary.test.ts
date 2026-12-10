/**
 * Pengujian unit turunan statistik rentang.
 */

import assert from "node:assert/strict";
import test from "node:test";
import {
  changeOf,
  percentChange,
  type MetricSummary,
} from "../../../../src/shared/telemetry/summary.ts";

function summary(count: number, first: number, last: number): MetricSummary {
  const point = (value: number) => ({ value, at: "2026-09-20T10:00:00.000Z" });
  return {
    count,
    first: count ? point(first) : null,
    last: count ? point(last) : null,
    min: null,
    max: null,
    avg: null,
  };
}

test("perubahan dan persen perubahan dari nilai awal ke akhir", () => {
  assert.equal(changeOf(summary(3, 400, 550)), 150);
  assert.equal(percentChange(summary(3, 400, 550)), 37.5);
  assert.equal(changeOf(summary(2, 500, 400)), -100);
  assert.equal(percentChange(summary(2, 500, 400)), -20);
});

test("kurang dari dua nilai menghasilkan null, bukan nol", () => {
  for (const s of [summary(0, 0, 0), summary(1, 400, 400)]) {
    assert.equal(changeOf(s), null);
    assert.equal(percentChange(s), null);
  }
});

test("persen perubahan null bila nilai awal nol", () => {
  assert.equal(changeOf(summary(2, 0, 5)), 5);
  assert.equal(percentChange(summary(2, 0, 5)), null);
});
