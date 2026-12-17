/**
 * Model tampilan kartu sensor: hanya pengukuran dan keadaan data, tanpa penilaian
 * kesegaran; data kosong tidak pernah menjadi nol.
 */

import assert from "node:assert/strict";
import test from "node:test";
import { cardView } from "../../../../../src/features/chambers/client/card-view.ts";
import {
  changeOf,
  percentChange,
  type MetricSummary,
} from "../../../../../src/shared/telemetry/summary.ts";

const at = "2026-12-09T03:00:00.000Z";
const point = (value: number) => ({ value, at });

const summary: MetricSummary = {
  count: 10,
  first: point(650),
  last: point(700),
  min: point(640),
  max: point(720),
  avg: 680,
};
const emptyMetric: MetricSummary = {
  count: 0,
  first: null,
  last: null,
  min: null,
  max: null,
  avg: null,
};

const input = { summary, quality: "OK" as string | null };

test("data normal: nilai terakhir tanpa badge, tidak ada status kesegaran maupun gauge", () => {
  const view = cardView(input);
  assert.equal(view.value, 700);
  assert.equal(view.badge, "none");
  assert.equal("gaugePercent" in view, false);
});

test("rentang kosong tidak menjadi nol", () => {
  const view = cardView({ ...input, summary: emptyMetric });
  assert.deepEqual([view.value, view.change, view.badge], [null, null, "noData"]);
  assert.equal(view.direction, null);
});

test("sensorError mengalahkan noData", () => {
  const view = cardView({ summary: emptyMetric, quality: "SENSOR_ERROR" });
  assert.equal(view.badge, "sensorError");
});

test("kualitas null (belum ada pembacaan) bukan sensorError", () => {
  const view = cardView({ summary: emptyMetric, quality: null });
  assert.equal(view.badge, "noData");
});

test("sensor error dengan nilai di rentang: angka ditandai nilai valid terakhir, nilai tidak hilang", () => {
  const view = cardView({ ...input, quality: "OUT_OF_RANGE" });
  assert.equal(view.value, 700);
  assert.equal(view.isLastValid, true);
  assert.equal(view.lastValidAt, at);
  const ok = cardView(input);
  assert.equal(ok.isLastValid, false);
  assert.equal(ok.lastValidAt, null);
});

test("perubahan dan arah dari awal ke akhir rentang", () => {
  const up = cardView(input);
  assert.deepEqual([up.change, up.direction], [50, "up"]);
  const down = cardView({ ...input, summary: { ...summary, first: point(750) } });
  assert.deepEqual([down.change, down.direction], [-50, "down"]);
  const flat = cardView({ ...input, summary: { ...summary, first: point(700) } });
  assert.deepEqual([flat.change, flat.direction], [0, "flat"]);
  const single = cardView({ ...input, summary: { ...summary, count: 1 } });
  assert.deepEqual([single.change, single.direction], [null, null]);
});

test("persen perubahan aman", () => {
  const oneRow: MetricSummary = { ...summary, count: 1 };
  const twoRows: MetricSummary = { ...summary, count: 2 };
  assert.equal(percentChange(oneRow), null);
  assert.equal(percentChange({ ...twoRows, first: { value: 0, at: "" } }), null);
  assert.equal(changeOf(twoRows), 50);
  assert.equal(percentChange({ ...twoRows, first: point(100), last: point(150) }), 50);
});
