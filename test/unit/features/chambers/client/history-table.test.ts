import assert from "node:assert/strict";
import test from "node:test";
import {
  freezeKey,
  pageItems,
  rowRange,
} from "../../../../../src/features/chambers/client/history-table.ts";

test("pageItems: ringkas dengan elipsis di sekitar halaman aktif", () => {
  assert.deepEqual(pageItems(1, 1), [1]);
  assert.deepEqual(pageItems(3, 5), [1, 2, 3, 4, 5]);
  assert.deepEqual(pageItems(1, 20), [1, 2, "gap", 20]);
  assert.deepEqual(pageItems(10, 20), [1, "gap", 9, 10, 11, "gap", 20]);
  assert.deepEqual(pageItems(20, 20), [1, "gap", 19, 20]);
  assert.deepEqual(pageItems(4, 20), [1, 2, 3, 4, 5, "gap", 20]);
});

test("rowRange: a–b dari n", () => {
  assert.deepEqual(rowRange(1, 25, 120, 25), { from: 1, to: 25 });
  assert.deepEqual(rowRange(5, 25, 120, 20), { from: 101, to: 120 });
  assert.deepEqual(rowRange(1, 25, 0, 0), { from: 0, to: 0 });
});

test("freezeKey: live memakai panjang rentang, riwayat memakai batasnya", () => {
  const a = freezeKey({ fromMs: 0, toMs: 900_000, anchor: "now" });
  const b = freezeKey({ fromMs: 1_000, toMs: 901_000, anchor: "now" });
  assert.equal(a, b);
  assert.notEqual(
    a,
    freezeKey({ fromMs: 0, toMs: 3_600_000, anchor: "now" }),
  );
  assert.notEqual(
    freezeKey({ fromMs: 0, toMs: 900_000, anchor: "pinned" }),
    freezeKey({ fromMs: 60_000, toMs: 960_000, anchor: "pinned" }),
  );
});
