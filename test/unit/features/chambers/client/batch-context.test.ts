import assert from "node:assert/strict";
import test from "node:test";
import { contextAtMs, stripView } from "../../../../../src/features/chambers/client/batch-context.ts";
import type { ChamberContext } from "../../../../../src/shared/telemetry/context.ts";

const context = (over: Partial<ChamberContext> = {}): ChamberContext => ({
  batch: { batchId: "BT-1", marketSource: "Pasar A" },
  groups: [],
  activeSession: {
    sessionId: "S-1",
    storageCondition: "ROOM_TEMP",
    startedAtUtc: "2026-12-10T00:00:00.000Z",
    endsAtUtc: "2026-12-10T06:00:00.000Z",
  },
  ...over,
});

test("tanpa batch: tampilan kosong", () => {
  assert.deepEqual(stripView(context({ batch: null })), { kind: "none" });
});

test("tanpa sesi berjalan: tidak ada pengujian, batch terakhir tidak ditampilkan", () => {
  assert.deepEqual(stripView(context({ activeSession: null })), { kind: "none" });
  assert.deepEqual(
    stripView(context({ activeSession: null, batch: { batchId: "BT-1", marketSource: "P" } })),
    { kind: "none" },
  );
});

test("sesi berjalan: batch, lokasi, dan tautan detail", () => {
  const view = stripView(context());
  assert.equal(view.kind, "batch");
  if (view.kind !== "batch") return;
  assert.equal(view.batchId, "BT-1");
  assert.equal(view.href, "/batches/BT-1");
  assert.equal(view.marketSource, "Pasar A");
});

test("ID batch di tautan di-encode", () => {
  const view = stripView(
    context({ batch: { batchId: "BT 1/2#x", marketSource: "P" } }),
  );
  assert.equal(view.kind === "batch" && view.href, "/batches/BT%201%2F2%23x");
});

test("lokasi kosong tampil sebagai garis, tidak mengarang teks", () => {
  const view = stripView(
    context({ batch: { batchId: "BT-1", marketSource: "  " } }),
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
    view.groups.map((g) => [g.badge, g.nameKey, g.stageNumber, g.timepointCode, g.active]),
    [
      ["SR", "context.roomTemp", 9, "H48", true],
      ["SD", "context.cold", 3, "H12", false],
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

test("konteks hanya dipatok ke waktu lalu pada mode riwayat", () => {
  const toMs = Date.parse("2026-12-21T00:00:00.000Z");
  const window = (anchor: "now" | "last-data" | "pinned") => ({ fromMs: toMs - 1000, toMs, anchor });
  assert.equal(contextAtMs(window("now")), null);
  // Alat berhenti mengirim data: strip tetap menilai sekarang, bukan data terakhir.
  assert.equal(contextAtMs(window("last-data")), null);
  assert.equal(contextAtMs(window("pinned")), toMs);
});
