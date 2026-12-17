/** Store hover grafik: pembaruan hanya bila nilai berubah, agar grafik tidak dirender ulang tiap gerakan mouse. */

import assert from "node:assert/strict";
import test from "node:test";
import { createHoverStore } from "../../../../../src/features/chambers/client/chart-hover.ts";

test("nilai awal null; set mengubah nilai dan memberi tahu pelanggan sekali", () => {
  const store = createHoverStore();
  assert.equal(store.get(), null);
  let calls = 0;
  store.subscribe(() => (calls += 1));
  store.set(100);
  assert.equal(store.get(), 100);
  assert.equal(calls, 1);
});

test("set dengan nilai yang sama tidak memberi tahu (gerakan mouse beruntun di titik yang sama)", () => {
  const store = createHoverStore();
  let calls = 0;
  store.subscribe(() => (calls += 1));
  store.set(5);
  store.set(5);
  store.set(5);
  assert.equal(calls, 1);
  store.set(null);
  assert.equal(calls, 2);
});

test("berhenti berlangganan: pelanggan tidak dipanggil lagi", () => {
  const store = createHoverStore();
  let calls = 0;
  const off = store.subscribe(() => (calls += 1));
  store.set(1);
  off();
  store.set(2);
  assert.equal(calls, 1);
});

test("hoverTarget: di ruang kosong kanan atau di luar rentang data menghasilkan null", async () => {
  const { hoverTarget } = await import("../../../../../src/features/chambers/client/chart-hover.ts");
  const range = { firstTs: 1_000, lastTs: 9_000, nowMs: 10_000, toleranceMs: 1_000 };
  assert.equal(hoverTarget(5_000, range), 5_000);
  assert.equal(hoverTarget(9_800, range), 9_800); // dalam toleransi titik terakhir
  assert.equal(hoverTarget(10_500, range), null); // ruang kosong setelah "sekarang"
  assert.equal(hoverTarget(9_000 + 1_500, { ...range, nowMs: 20_000 }), null); // data berhenti
  assert.equal(hoverTarget(-500, range), null); // sebelum data pertama
  assert.equal(hoverTarget(5_000, { ...range, firstTs: null, lastTs: null }), null); // tanpa data
});
