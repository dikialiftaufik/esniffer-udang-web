/**
 * Model tampilan kartu sensor: status hanya dari median MQ-137 saat ada sesi
 * pengukuran, data kosong tidak pernah menjadi nol.
 */

import assert from "node:assert/strict";
import test from "node:test";
import { cardView } from "../../../../../src/features/chambers/client/card-view.ts";
import type { ChamberContext } from "../../../../../src/shared/telemetry/context.ts";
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

const mq137Input = {
  metric: "mq137" as const,
  summary,
  quality: "OK" as string | null,
  context: null as ChamberContext | null,
  mq137Median30s: 480 as number | null,
  /** Akhir jendela halaman: sesi harus masih berjalan sesudahnya. */
  windowEndMs: Date.parse(at),
};
const noSession: ChamberContext = { batch: null, groups: [], activeSession: null };
const active: ChamberContext = {
  ...noSession,
  activeSession: {
    sessionId: "S-1",
    storageCondition: "ROOM_TEMP",
    startedAtUtc: "2026-12-09T02:00:00.000Z",
    endsAtUtc: "2026-12-09T04:00:00.000Z",
  },
};

test("tanpa sesi: MQ-137 tidak diberi status", () => {
  const view = cardView({ ...mq137Input, context: noSession });
  assert.equal(view.badge, "none");
  assert.equal(view.gaugePercent, null);
});

test("sesi yang berakhir sebelum akhir jendela tidak memberi status (konteks basi)", () => {
  const ended = cardView({ ...mq137Input, context: active, windowEndMs: Date.parse("2026-12-09T04:30:00.000Z") });
  assert.equal(ended.badge, "none");
  assert.equal(ended.gaugePercent, null);
  // Akhir sesi tidak termasuk: tepat di akhir jendela sudah selesai.
  const atEnd = cardView({ ...mq137Input, context: active, windowEndMs: Date.parse("2026-12-09T04:00:00.000Z") });
  assert.equal(atEnd.badge, "none");
  const running = cardView({ ...mq137Input, context: active, windowEndMs: Date.parse("2026-12-09T03:59:59.999Z") });
  assert.equal(running.badge, "fresh");
});

test("konteks belum termuat (null) dibaca sama dengan tanpa sesi", () => {
  assert.equal(cardView(mq137Input).badge, "none");
});

test("sesi aktif: status dari median, bukan nilai terakhir", () => {
  const view = cardView({ ...mq137Input, mq137Median30s: 480, context: active });
  assert.equal(view.badge, "fresh");
  assert.equal(view.value, 700, "angka kartu tetap nilai terakhir");
});

test("status mengikuti batas MQ-137 lewat classifyMq137", () => {
  const badge = (median: number) =>
    cardView({ ...mq137Input, mq137Median30s: median, context: active }).badge;
  assert.equal(badge(500), "fresh");
  assert.equal(badge(500.5), "edible");
  assert.equal(badge(600), "edible");
  assert.equal(badge(600.5), "spoiled");
});

test("sesi aktif tanpa median yang terbatas: tanpa status dan tanpa gauge", () => {
  for (const median of [null, Number.NaN, Number.POSITIVE_INFINITY]) {
    const view = cardView({ ...mq137Input, mq137Median30s: median, context: active });
    assert.equal(view.badge, "noData", String(median));
    assert.equal(view.gaugePercent, null, String(median));
  }
});

test("gauge dijepit 2-98 dari skala MQ-137", () => {
  const gauge = (median: number) =>
    cardView({ ...mq137Input, mq137Median30s: median, context: active }).gaugePercent;
  assert.equal(gauge(500), 50);
  assert.equal(gauge(0), 2);
  assert.equal(gauge(4095), 98);
});

test("rentang kosong tidak menjadi nol", () => {
  const view = cardView({ ...mq137Input, summary: emptyMetric });
  assert.deepEqual([view.value, view.change, view.badge], [null, null, "noData"]);
  assert.equal(view.direction, null);
  assert.equal(view.gaugePercent, null);
});

test("sensorError mengalahkan semua badge lain", () => {
  const view = cardView({
    ...mq137Input,
    quality: "SENSOR_ERROR",
    context: active,
    summary: emptyMetric,
  });
  assert.equal(view.badge, "sensorError");
});

test("kualitas null (belum ada pembacaan) bukan sensorError", () => {
  const view = cardView({ ...mq137Input, quality: null, summary: emptyMetric });
  assert.equal(view.badge, "noData");
});

test("sensor error dengan nilai di rentang: angka ditandai nilai valid terakhir", () => {
  const view = cardView({ ...mq137Input, quality: "OUT_OF_RANGE" });
  assert.equal(view.isLastValid, true);
  assert.equal(view.lastValidAt, at);
  const ok = cardView(mq137Input);
  assert.equal(ok.isLastValid, false);
  assert.equal(ok.lastValidAt, null);
});

test("selain MQ-137 ikut status sampel dari median MQ-137, tanpa gauge", () => {
  for (const metric of ["mq136", "mq4", "temp", "hum"] as const) {
    const view = cardView({ ...mq137Input, metric, context: active });
    assert.equal(view.badge, "fresh", metric);
    assert.equal(view.gaugePercent, null, metric);
    assert.equal(cardView({ ...mq137Input, metric, context: noSession }).badge, "none", metric);
    assert.equal(cardView({ ...mq137Input, metric, context: active, mq137Median30s: null }).badge, "none", metric);
  }
  assert.equal(
    cardView({ ...mq137Input, metric: "temp", summary: emptyMetric }).badge,
    "noData",
  );
});

test("perubahan dan arah dari awal ke akhir rentang", () => {
  const up = cardView(mq137Input);
  assert.deepEqual([up.change, up.direction], [50, "up"]);
  const down = cardView({ ...mq137Input, summary: { ...summary, first: point(750) } });
  assert.deepEqual([down.change, down.direction], [-50, "down"]);
  const flat = cardView({ ...mq137Input, summary: { ...summary, first: point(700) } });
  assert.deepEqual([flat.change, flat.direction], [0, "flat"]);
  const single = cardView({ ...mq137Input, summary: { ...summary, count: 1 } });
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
