import assert from "node:assert/strict";
import test from "node:test";
import { deliveryQuality } from "../../../../src/shared/telemetry/delivery-quality.ts";

const T = Date.parse("2026-11-06T01:00:00Z");
const r = (ms: number, seq: number, boot = "a", latency = 100) => ({ deviceId: "d", bootId: boot, sequence: BigInt(seq),
  sampleUptimeMs: BigInt(ms), measuredAt: new Date(T + ms), receivedAt: new Date(T + ms + latency), timeQuality: "SYNCED" as const });
const stage = (code: string, readings: ReturnType<typeof r>[], seconds = 4) =>
  ({ timepointCode: code, startedAtUtc: new Date(T), endedAtUtc: new Date(T + seconds * 1000), readings });

test("satu tahap: kelengkapan, pengiriman, latency, dan interval", () => {
  const q = deliveryQuality([stage("H0", [r(0, 1), r(500, 2), r(3100, 4), r(3600, 5)])]);
  assert.equal(q.expected, 8);
  assert.equal(q.completenessPct, 50);
  assert.equal(q.missing, 1);
  assert.equal(q.deliveryPct, 80);
  assert.equal(q.medianLatencyMs, 100);
  assert.equal(q.latencyWithinPct, 100);
  assert.equal(q.medianIntervalMs, 500);
  assert.equal(q.maxGapMs, 2600);
  assert.equal(q.maxGapCode, "H0");
  assert.deepEqual(q.stagesWithGaps, ["H0"]);
});

test("jeda antar-tahap dalam satu boot bukan kehilangan", () => {
  const two = deliveryQuality([stage("H0", [r(0, 1), r(500, 2)]), stage("H6", [r(0, 900), r(500, 901)])]);
  assert.equal(two.missing, 0);
  assert.equal(two.maxGapMs, 500);
});

test("boot baru dengan sequence mulai 1 tidak menurunkan keberhasilan kirim", () => {
  const q = deliveryQuality([stage("H0", [r(0, 500), r(500, 501), r(1000, 1, "b"), r(1500, 2, "b")])]);
  assert.equal(q.missing, 0);
  assert.equal(q.deliveryPct, 100);
});

test("nilai yang tidak bisa dihitung = null; duplikat dibuang", () => {
  const empty = deliveryQuality([stage("H0", [])]);
  assert.equal(empty.completenessPct, 0);
  assert.equal(empty.deliveryPct, null);
  assert.equal(empty.missing, null);
  assert.equal(empty.medianLatencyMs, null);
  assert.equal(empty.maxGapMs, null);
  assert.equal(deliveryQuality([]).completenessPct, null);
  assert.equal(deliveryQuality([stage("H0", [r(0, 1, "a", -50), r(500, 2, "a", -50)])]).medianLatencyMs, null);
  assert.equal(deliveryQuality([stage("H0", [r(0, 1), r(0, 1)])]).stored, 1);
});
