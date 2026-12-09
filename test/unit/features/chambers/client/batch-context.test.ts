import assert from "node:assert/strict";
import test from "node:test";
import { stripView } from "../../../../../src/features/chambers/client/batch-context.ts";
import type { ChamberContext } from "../../../../../src/shared/telemetry/context.ts";

const context = (over: Partial<ChamberContext> = {}): ChamberContext => ({
  batch: { batchId: "BT-1", marketSource: "Pasar A", locked: false },
  groups: [],
  activeSession: null,
  ...over,
});

test("tanpa batch: tampilan kosong", () => {
  assert.deepEqual(stripView(context({ batch: null })), { kind: "none" });
});

test("batch berjalan memakai label Batch dan tautan detail", () => {
  const view = stripView(context());
  assert.equal(view.kind, "batch");
  if (view.kind !== "batch") return;
  assert.equal(view.labelKey, "context.batch");
  assert.equal(view.batchId, "BT-1");
  assert.equal(view.href, "/batches/BT-1");
  assert.equal(view.marketSource, "Pasar A");
});

test("batch terkunci memakai label Batch terakhir", () => {
  const view = stripView(
    context({ batch: { batchId: "BT-1", marketSource: "Pasar A", locked: true } }),
  );
  assert.equal(view.kind === "batch" && view.labelKey, "context.lastBatch");
});

test("ID batch di tautan di-encode", () => {
  const view = stripView(
    context({ batch: { batchId: "BT 1/2#x", marketSource: "P", locked: false } }),
  );
  assert.equal(view.kind === "batch" && view.href, "/batches/BT%201%2F2%23x");
});

test("lokasi kosong tampil sebagai garis, tidak mengarang teks", () => {
  const view = stripView(
    context({ batch: { batchId: "BT-1", marketSource: "  ", locked: false } }),
  );
  assert.equal(view.kind === "batch" && view.marketSource, null);
});

test("grup: suhu ruang (SR) lebih dulu, lalu dingin (SD), apa pun urutan masuknya", () => {
  const view = stripView(
    context({
      groups: [
        { storageCondition: "COLD", stageNumber: 3, timepointCode: "H12" },
        { storageCondition: "ROOM_TEMP", stageNumber: 9, timepointCode: "H48" },
      ],
    }),
  );
  assert.equal(view.kind, "batch");
  if (view.kind !== "batch") return;
  assert.deepEqual(
    view.groups.map((g) => [g.badge, g.nameKey, g.stageNumber, g.timepointCode]),
    [
      ["SR", "context.roomTemp", 9, "H48"],
      ["SD", "context.cold", 3, "H12"],
    ],
  );
});

test("hanya satu grup: hanya satu kotak", () => {
  const view = stripView(
    context({
      groups: [{ storageCondition: "COLD", stageNumber: 1, timepointCode: "H0" }],
    }),
  );
  assert.equal(view.kind === "batch" && view.groups.length, 1);
});

test("tanpa grup bertahap: batch tetap tampil dengan daftar grup kosong", () => {
  const view = stripView(context());
  assert.deepEqual(view.kind === "batch" && view.groups, []);
});
