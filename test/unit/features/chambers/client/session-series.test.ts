import assert from "node:assert/strict";
import test from "node:test";
import { elapsedTicks, isLone, sessionRows } from "../../../../../src/features/chambers/client/session-series.ts";

const at = (second: number, mq137: number | null) => ({
  measuredAt: new Date(second * 1000).toISOString(),
  mq137,
  mq136: null,
  mq4: null,
  temperature: null,
  humidity: null,
});

test("waktu naik ketat; waktu kembar digabung tanpa menghapus nilai", () => {
  const rows = sessionRows([at(2, 5), at(1, 3), at(2, null)]);
  assert.deepEqual(rows.map((r) => [r.ts, r.mq137]), [[1000, 3], [2000, 5]]);
});

test("jeda panjang memutus garis dan menyisakan titik tunggal", () => {
  const rows = sessionRows([at(0, 1), at(1, 1), at(2, 1), at(60, 1)]);
  assert.equal(rows.length, 5);
  assert.equal(rows[3].mq137, null);
  assert.equal(isLone(rows, 4, "mq137"), true);
});

test("tick detik bulat mengikuti rentang tampilan", () => {
  assert.deepEqual(elapsedTicks(0, 900, 6), [0, 150, 300, 450, 600, 750, 900]);
  assert.deepEqual(elapsedTicks(95, 160, 6), [105, 120, 135, 150]);
});
