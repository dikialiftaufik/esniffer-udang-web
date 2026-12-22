import assert from "node:assert/strict";
import test from "node:test";
import * as edit from "../../../../../src/features/batches/model/batch-edit.ts";
import type { BatchDetail } from "../../../../../src/features/batches/model/view-types.ts";

/** Baris lama: tanpa lokasi awal, pembeli, waktu berangkat, dan data per udang. */
const legacy = {
  batchId: "BT-1", departedAtUtc: null, procuredAtUtc: "2026-11-06T00:00:00.000Z", arrivedAtUtc: "2026-11-06T01:00:00.000Z",
  departureLocation: null, buyerName: null, buyerEmail: null, marketSource: "Ciroyom", sourceType: "market",
  shrimpType: null, shrimpCount: 10, totalWeightG: 480, initialCondition: "dead",
  coolerTempDepartureC: null, coolerTempMarketC: 2, coolerTempLabC: 3, shrimpMeasurements: [],
  sampleGroups: [
    { storageCondition: "room_temp", sampleShrimpCount: 4, visualCheck: "normal" },
    { storageCondition: "cold", sampleShrimpCount: 4, visualCheck: "normal" },
  ],
} as unknown as BatchDetail;

test("kelompok lama: field kosong tetap kosong, tanpa nilai bawaan karangan", () => {
  const values = edit.batchToFormValues(legacy);
  assert.equal(values.departedAt, "");
  assert.equal(values.departureLocation, "");
  assert.equal(values.coolerDeparture, "");
  assert.equal(values.shrimpType, "");
  assert.equal(values.procuredAt, "2026-11-06T07:00");
  assert.deepEqual(values.shrimpTemperatures, []);
});

test("hanya field yang berubah yang dikirim", () => {
  const initial = edit.batchToFormValues(legacy);
  assert.deepEqual(edit.buildPatch(initial, initial), {});
  assert.deepEqual(edit.buildPatch(initial, { ...initial, marketSource: "Andir", buyerName: "Uji" }), {
    marketSource: "Andir",
    buyerName: "Uji",
  });
  assert.deepEqual(edit.buildPatch(initial, { ...initial, sampleShrimpCountCold: "3" }), {
    grouping: { sampleShrimpCountCold: 3 },
  });
  const moved = edit.buildPatch(initial, { ...initial, arrivedAt: "2026-11-06T08:30" });
  assert.equal(moved.arrivedAtUtc, "2026-11-06T01:30:00.000Z");
  assert.equal(moved.deviationAcknowledged, false);
});

test("galat field lama yang kosong diabaikan, galat field yang diubah tidak", () => {
  const initial = edit.batchToFormValues(legacy);
  assert.deepEqual(edit.editErrors(initial, { ...initial, marketSource: "Andir" }), {});
  assert.ok(edit.editErrors(initial, { ...initial, marketSource: "" }).marketSource);
});

test("menyunting satu baris per udang mewajibkan semua baris terisi", () => {
  const initial = edit.batchToFormValues(legacy);
  const current = { ...initial, shrimpTemperatures: ["2"], shrimpLengths: ["11"] };
  const errors = edit.editErrors(initial, current);
  assert.ok(errors["shrimpTemp-2"]);
  assert.ok(!errors.shrimpType, "jenis udang lama yang kosong tidak ikut dipersoalkan");
});
