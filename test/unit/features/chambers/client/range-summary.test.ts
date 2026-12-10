/**
 * Pembaruan ringkasan rentang dari tick SSE dan jadwal pengambilannya.
 */

import assert from "node:assert/strict";
import test from "node:test";
import {
  FUTURE_SLACK_MS,
  applyTick,
  pollMsFor,
} from "../../../../../src/features/chambers/client/range-summary.ts";
import type { StreamTick } from "../../../../../src/features/chambers/hooks/useChamberStream.ts";
import type {
  MetricSummary,
  RangeSummary,
} from "../../../../../src/shared/telemetry/summary.ts";

const point = (value: number, at: string) => ({ value, at });
const empty: MetricSummary = {
  count: 0,
  first: null,
  last: null,
  min: null,
  max: null,
  avg: null,
};
const metric = (): MetricSummary => ({
  count: 2,
  first: point(400, "2026-12-09T03:00:00.000Z"),
  last: point(600, "2026-12-09T03:00:10.000Z"),
  min: point(400, "2026-12-09T03:00:00.000Z"),
  max: point(600, "2026-12-09T03:00:10.000Z"),
  avg: 500,
});

function summary(): RangeSummary {
  return {
    from: "2026-12-09T02:45:00.000Z",
    to: "2026-12-09T03:00:10.000Z",
    rows: 2,
    metrics: {
      mq137: metric(),
      mq136: metric(),
      mq4: metric(),
      temp: empty,
      hum: empty,
    },
    mq137Median30s: 500,
  };
}

function tick(
  measuredAt: string,
  mq137: number | null,
  options: { timeQuality?: string; quality?: string } = {},
): StreamTick {
  const quality = options.quality ?? "OK";
  const cell = (value: number | null) => ({ value, unit: "raw", quality });
  return {
    historySequence: "9",
    device: { id: "d", mqttDeviceId: "m", name: "n" },
    measuredAt,
    receivedAt: measuredAt,
    measurementTimeQuality: options.timeQuality ?? "SYNCED",
    values: {
      temperatureC: cell(31.5),
      humidityPercent: cell(60),
      mq137Raw: cell(mq137),
      mq136Raw: cell(mq137),
      mq4Raw: cell(mq137),
    },
  };
}

test("tick lebih baru memperbarui last, min, max, count, rows, dan batas akhir", () => {
  const out = applyTick(summary(), tick("2026-12-09T03:00:11.000Z", 700));
  assert.equal(out.rows, 3);
  assert.equal(out.to, "2026-12-09T03:00:11.000Z");
  const m = out.metrics.mq137;
  assert.equal(m.count, 3);
  assert.deepEqual(m.last, point(700, "2026-12-09T03:00:11.000Z"));
  assert.deepEqual(m.max, point(700, "2026-12-09T03:00:11.000Z"));
  assert.deepEqual(m.min, point(400, "2026-12-09T03:00:00.000Z"));
  assert.deepEqual(m.first, point(400, "2026-12-09T03:00:00.000Z"));
  assert.equal(m.avg, (500 * 2 + 700) / 3);
});

test("nilai ekstrem yang sama tidak menggeser waktu kemunculan paling awal", () => {
  const out = applyTick(summary(), tick("2026-12-09T03:00:11.000Z", 400));
  assert.equal(out.metrics.mq137.min?.at, "2026-12-09T03:00:00.000Z");
});

test("tick yang tidak lebih baru dari batas akhir diabaikan (objek sama)", () => {
  const before = summary();
  assert.equal(applyTick(before, tick("2026-12-09T03:00:10.000Z", 700)), before);
  assert.equal(applyTick(before, tick("2026-12-09T02:59:00.000Z", 700)), before);
  assert.equal(applyTick(before, tick("bukan-tanggal", 700)), before);
});

test("waktu ukur UNKNOWN tidak masuk ringkasan", () => {
  const before = summary();
  const out = applyTick(before, tick("2026-12-09T03:00:11.000Z", 700, { timeQuality: "UNKNOWN" }));
  assert.equal(out, before);
});

test("RECONSTRUCTED dihitung seperti SYNCED", () => {
  const out = applyTick(
    summary(),
    tick("2026-12-09T03:00:11.000Z", 700, { timeQuality: "RECONSTRUCTED" }),
  );
  assert.equal(out.rows, 3);
});

test("sensor null atau berkualitas bukan OK tidak menambah count, tapi baris tetap dihitung", () => {
  const nullValue = applyTick(summary(), tick("2026-12-09T03:00:11.000Z", null));
  assert.equal(nullValue.rows, 3);
  assert.equal(nullValue.metrics.mq137.count, 2);
  assert.equal(nullValue.metrics.mq137.last?.value, 600);
  assert.equal(nullValue.metrics.temp.count, 1, "metrik lain tetap masuk");

  const bad = applyTick(
    summary(),
    tick("2026-12-09T03:00:11.000Z", 9999, { quality: "OUT_OF_RANGE" }),
  );
  assert.equal(bad.rows, 3);
  assert.equal(bad.metrics.mq137.count, 2);
  assert.equal(bad.metrics.mq137.max?.value, 600);
});

test("metrik kosong terisi dari tick pertama: first, last, min, max, avg", () => {
  const out = applyTick(summary(), tick("2026-12-09T03:00:11.000Z", 700));
  const temp = out.metrics.temp;
  assert.equal(temp.count, 1);
  const p = point(31.5, "2026-12-09T03:00:11.000Z");
  assert.deepEqual([temp.first, temp.last, temp.min, temp.max, temp.avg], [p, p, p, p, 31.5]);
});

test("ringkasan asal tidak diubah", () => {
  const before = summary();
  applyTick(before, tick("2026-12-09T03:00:11.000Z", 700));
  assert.deepEqual(before, summary());
});

test("tick dari jam alat yang mendahului server diabaikan, tick normal berikutnya tetap masuk", () => {
  const now = Date.parse("2026-12-09T03:00:12.000Z");
  const before = summary();
  const future = tick(new Date(now + FUTURE_SLACK_MS + 1000).toISOString(), 700);
  const ignored = applyTick(before, future, now);
  assert.equal(ignored, before, "batas akhir tidak boleh maju");
  const next = applyTick(ignored, tick("2026-12-09T03:00:11.000Z", 650), now);
  assert.equal(next.rows, 3);
  assert.equal(next.to, "2026-12-09T03:00:11.000Z");
});

test("tick yang sedikit di depan jam server (dalam toleransi) tetap dihitung", () => {
  const now = Date.parse("2026-12-09T03:00:12.000Z");
  const at = new Date(now + FUTURE_SLACK_MS).toISOString();
  const out = applyTick(summary(), tick(at, 700), now);
  assert.equal(out.rows, 3);
  assert.equal(out.to, at);
});

test("selang pengambilan menurut panjang rentang", () => {
  const MIN = 60_000;
  const HOUR = 60 * MIN;
  const DAY = 24 * HOUR;
  assert.equal(pollMsFor(MIN), 2000);
  assert.equal(pollMsFor(HOUR), 2000);
  assert.equal(pollMsFor(HOUR + 1), 10_000);
  assert.equal(pollMsFor(DAY), 10_000);
  assert.equal(pollMsFor(DAY + 1), 60_000);
  assert.equal(pollMsFor(7 * DAY), 60_000);
  assert.equal(pollMsFor(7 * DAY + 1), 300_000);
  assert.equal(pollMsFor(365 * DAY), 300_000);
});
