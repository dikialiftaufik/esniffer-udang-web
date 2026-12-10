/**
 * Pengujian model rentang dan jendela waktu dashboard chamber.
 */

import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_RANGE,
  RANGE_GROUPS,
  RANGE_KEYS,
  axisStepMs,
  bucketFor,
  parseRange,
  rangeMs,
  resolveWindow,
} from "../../../../../src/features/chambers/client/ranges.ts";
import { axisTicks } from "../../../../../src/features/chambers/client/series.ts";

const MINUTE = 60_000;
const DAY = 86_400_000;

test("daftar rentang, bawaan, dan kelompoknya", () => {
  assert.deepEqual(
    [...RANGE_KEYS],
    ["1m", "3m", "5m", "15m", "1h", "4h", "16h", "1d", "3d", "1w", "4w", "1mo", "3mo", "6mo", "1y"],
  );
  assert.equal(DEFAULT_RANGE, "15m");
  assert.deepEqual(
    RANGE_GROUPS.map((g) => [g.labelKey, [...g.ranges]]),
    [
      ["range.groupMinutes", ["1m", "3m", "5m", "15m"]],
      ["range.groupHours", ["1h", "4h", "16h"]],
      ["range.groupDays", ["1d", "3d", "1w", "4w", "1mo"]],
      ["range.groupMonths", ["3mo", "6mo", "1y"]],
    ],
  );
});

test("durasi tiap rentang", () => {
  assert.deepEqual(RANGE_KEYS.map(rangeMs), [
    MINUTE, 3 * MINUTE, 5 * MINUTE, 15 * MINUTE,
    60 * MINUTE, 240 * MINUTE, 960 * MINUTE,
    DAY, 3 * DAY, 7 * DAY, 28 * DAY, 30 * DAY,
    90 * DAY, 182 * DAY, 365 * DAY,
  ]);
});

test("bucket berganti tepat di batas durasi", () => {
  assert.deepEqual(bucketFor(DAY), { bucket: "500ms", stepMs: 500 });
  assert.deepEqual(bucketFor(DAY + 1), { bucket: "5s", stepMs: 5_000 });
  assert.deepEqual(bucketFor(7 * DAY), { bucket: "5s", stepMs: 5_000 });
  assert.deepEqual(bucketFor(7 * DAY + 1), { bucket: "30s", stepMs: 30_000 });
  assert.deepEqual(bucketFor(30 * DAY), { bucket: "30s", stepMs: 30_000 });
  assert.deepEqual(bucketFor(30 * DAY + 1), { bucket: "1m", stepMs: MINUTE });
  assert.deepEqual(bucketFor(92 * DAY), { bucket: "1m", stepMs: MINUTE });
  assert.deepEqual(bucketFor(92 * DAY + 1), { bucket: "5m", stepMs: 5 * MINUTE });
});

test("tiap rentang tidak melebihi 172800 bucket", () => {
  for (const k of RANGE_KEYS) assert.ok(rangeMs(k) / bucketFor(rangeMs(k)).stepMs <= 172_800, k);
});

test("sumbu X berisi 5–9 tick di semua rentang, sejajar maupun tidak", () => {
  // 17:00 UTC = 00:00 WIB (sejajar); geseran 1.234.567 ms tidak sejajar.
  const midnightWib = Date.UTC(2026, 11, 8, 17);
  for (const k of RANGE_KEYS) {
    for (const from of [midnightWib, midnightWib + 1_234_567]) {
      const ms = rangeMs(k);
      const count = axisTicks(from, from + ms, axisStepMs(ms)).length;
      assert.ok(count >= 5 && count <= 9, `${k}: ${count} tick`);
    }
  }
});

const base = { mode: "live" as const, rangeMs: 900_000, startMs: null, nowMs: 10_000_000 };

test("live dengan data segar berakhir di sekarang", () => {
  assert.equal(resolveWindow({ ...base, lastDataMs: 9_990_000 }).anchor, "now");
});

test("live dengan data basi berakhir di data terakhir", () => {
  assert.deepEqual(resolveWindow({ ...base, lastDataMs: 5_000_000 }),
    { fromMs: 4_100_000, toMs: 5_000_000, anchor: "last-data" });
});

test("data kembali segar → jendela kembali ke sekarang", () => {
  assert.equal(resolveWindow({ ...base, lastDataMs: 9_999_000 }).toMs, 10_000_000);
});

test("data baru dianggap basi setelah lewat 15 detik", () => {
  assert.equal(resolveWindow({ ...base, lastDataMs: 9_985_000 }).anchor, "now");
  assert.equal(resolveWindow({ ...base, lastDataMs: 9_984_999 }).anchor, "last-data");
});

test("live tanpa data sama sekali berakhir di sekarang", () => {
  assert.deepEqual(resolveWindow({ ...base, lastDataMs: null }),
    { fromMs: 9_100_000, toMs: 10_000_000, anchor: "now" });
});

test("riwayat disematkan dari waktu mulai", () => {
  assert.deepEqual(resolveWindow({ ...base, mode: "history", startMs: 1_000_000, lastDataMs: null }),
    { fromMs: 1_000_000, toMs: 1_900_000, anchor: "pinned" });
});

test("riwayat tanpa waktu mulai mundur satu rentang dari sekarang", () => {
  assert.deepEqual(resolveWindow({ ...base, mode: "history", lastDataMs: 5_000_000 }),
    { fromMs: 9_100_000, toMs: 10_000_000, anchor: "pinned" });
});

test("parseRange", () => {
  assert.equal(parseRange("24h"), "1d");
  assert.equal(parseRange("abc"), "15m");
  assert.equal(parseRange(null), "15m");
  for (const k of RANGE_KEYS) assert.equal(parseRange(k), k);
});
