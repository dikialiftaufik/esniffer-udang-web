import assert from "node:assert/strict";
import test from "node:test";
import * as model from "../../../../../src/features/batches/model/wizard-testing.ts";
import type { GroupItem } from "../../../../../src/features/batches/model/view-types.ts";

const group = { groupId: "g1", storageCondition: "cold", sampleShrimpCount: 2 } as GroupItem;

test("form sesi baru: satu baris per udang + berat, caption bawaan sesuai penyimpanan", () => {
  const form = model.newTestForm(group);
  assert.equal(form.temps.length, 2);
  assert.deepEqual(form.slots.map((s) => s.caption), ["suhu-udang1-tahap1-sd", "suhu-udang2-tahap1-sd", "berat-udang1-tahap1-sd"]);
  assert.equal(form.durationMinutes, "15");
  assert.equal(form.captureMode, "live");
});

test("payload sesi: hanya foto terpilih yang dikirim, caption-nya ikut", () => {
  const form = model.newTestForm(group);
  const file = new File(["x"], "b.png", { type: "image/png" });
  form.slots[1] = { ...form.slots[1], file };
  form.temps = ["3.1", "3.3"];
  form.weight = "478.5";
  const out = model.toSessionForm(form, group, "c1");
  assert.deepEqual(out.photos, [file]);
  assert.deepEqual(out.photoCaptions, ["suhu-udang2-tahap1-sd"]);
  assert.deepEqual(out.shrimpTemps, ["3.1", "3.3"]);
  assert.equal(out.timepointCode, "H0");
  assert.equal(out.chamberId, "c1");
  assert.equal(out.durationMinutes, 15);
});

test("sesi tidak lengkap tidak dihitung sebagai sesi yang sudah ada", () => {
  const sessions = (status: string) => ({ ...group, sessions: [{ status }] }) as unknown as GroupItem;
  assert.ok(model.existingSession(sessions("incomplete")), "H0 tak lengkap tetap ada: server menolak H0 kedua");
  assert.ok(model.existingSession(sessions("open")));
});
