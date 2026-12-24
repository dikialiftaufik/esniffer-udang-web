import assert from "node:assert/strict";
import test from "node:test";
import { stageBaseline, timePatch } from "../../../../../src/features/batches/model/stage-edit.ts";
import { stageStartProblem } from "../../../../../src/shared/dataset/stage-order.ts";

const session = {
  sessionId: "s1", timepointCode: "H6", shrimpTemps: [5], shrimpTempC: 5, shrimpWeightG: 40,
  startedAtUtc: "2026-01-02T03:00:20.000Z", endedAtUtc: "2026-01-02T03:15:20.000Z",
};
const base = stageBaseline(session as never, 1, "room_temp", 2, []);

test("waktu yang tidak disentuh tidak dikirim, durasi lama utuh sampai detiknya", () => {
  assert.deepEqual(timePatch(base, base.form).patch, {});
  const moved = timePatch(base, { ...base.form, startTimeWib: "2026-01-02T11:00" });
  assert.deepEqual(moved.patch, { startedAtUtc: "2026-01-02T04:00:00.000Z", endedAtUtc: "2026-01-02T04:15:00.000Z" });
});

test("durasi di luar 1-120 menit atau kosong tidak sah", () => {
  for (const durationMinutes of ["", "0", "121"])
    assert.equal(timePatch(base, { ...base.form, durationMinutes }).invalid, true, durationMinutes);
});

test("sesi tanpa waktu tersimpan tetap bisa dibuka", () => {
  const empty = stageBaseline({ ...session, startedAtUtc: undefined, endedAtUtc: undefined } as never, 1, "cold", 1, []);
  assert.equal(empty.startedAtUtc, null);
  assert.equal(empty.form.durationMinutes, "");
});

test("urutan waktu tahap mengikuti pembelian dan timepoint", () => {
  const at = (iso: string) => stageStartProblem(new Date(iso), "H6", "2026-01-02T00:00:00.000Z", [
    { timepointCode: "H0", startedAtUtc: "2026-01-02T02:00:00.000Z" },
    { timepointCode: "D1", startedAtUtc: "2026-01-03T02:00:00.000Z" },
    { timepointCode: "H48" },
  ]);
  assert.match(at("2026-01-01T23:59:00.000Z")!, /sebelum udang dibeli/);
  assert.match(at("2026-01-02T02:00:00.000Z")!, /setelah tahap H0/);
  assert.equal(at("2026-01-02T08:00:00.000Z"), null);
  assert.match(at("2026-01-03T02:00:00.000Z")!, /sebelum tahap D1/);
});
