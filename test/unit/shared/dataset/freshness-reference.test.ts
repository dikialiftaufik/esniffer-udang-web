/**
 * Pengujian unit tabel referensi kesegaran dan klasifikasi MQ-137.
 */

import assert from "node:assert/strict";
import test from "node:test";
import {
  classifyMq137,
  FRESHNESS_REFERENCE,
} from "../../../../src/shared/dataset/freshness-reference.ts";

test("batas MQ-137", () => {
  assert.equal(classifyMq137(500), "fresh");
  assert.equal(classifyMq137(500.5), "edible");
  assert.equal(classifyMq137(600), "edible");
  assert.equal(classifyMq137(600.5), "spoiled");
});

test("sel tanpa data tetap null", () => {
  for (const m of ["mq136", "mq4", "temp", "hum"] as const)
    assert.equal(FRESHNESS_REFERENCE.COLD[m].spoiled, null);
});
