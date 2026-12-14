import assert from "node:assert/strict";
import test from "node:test";
import {
  freezeKey,
} from "../../../../../src/features/chambers/client/history-table.ts";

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
