import assert from "node:assert/strict";
import test from "node:test";
import * as calibration from "../../../../../src/shared/calibration/calibration.ts";
import * as dataset from "../../../../../src/shared/dataset/dataset.ts";
import * as stageOrder from "../../../../../src/shared/dataset/stage-order.ts";
import * as photoQueue from "../../../../../src/features/batches/client/photo-queue.ts";
import * as wizard from "../../../../../src/features/batches/model/batch-wizard.ts";
import * as wibInput from "../../../../../src/shared/time/wib-input.ts";
import { createReactHarness } from "../../../../helpers/react-harness.ts";

type Submit = (form: Record<string, unknown>) => Promise<boolean | "photos">;

function setup(options: { photoFails?: boolean; batch?: object } = {}) {
  const harness = createReactHarness();
  const { useSessionModal } = harness.load<{ useSessionModal: (o: object) => { handleSessionModalSubmit: Submit; sessionModal: { err: string | null } | null; setSessionModal: (form: never) => void } }>(
    "src/features/batches/hooks/useSessionModal.ts",
    {
      "../../../shared/calibration/calibration.ts": calibration,
      "../../../shared/dataset/dataset.ts": dataset,
      "../../../shared/dataset/stage-order.ts": stageOrder,
      "../model/batch-wizard.ts": wizard,
      "../client/photo-queue.ts": photoQueue,
      "../../../shared/time/wib-input.ts": wibInput,
    },
  );
  const posted: Array<Record<string, unknown>> = [];
  const log: string[] = [];
  const done = { mins: [1, 1], starts: [0, 60_000] };
  const hook = harness.mount(() =>
    useSessionModal({
      batch: { revisionId: "r1", sampleGroups: [], ...options.batch },
      batchId: "BT-1",
      nowMs: 10_000_000,
      calibRun: { g1: done },
      chambers: [],
      setBusy() {},
      setError: (message: string | null) => log.push(`error:${message}`),
      notify() {},
      openResult() {},
      refresh: () => log.push("refresh"),
      isCalibrated: () => true,
      resetCalibration: async () => void log.push("reset"),
      callJson: async (_url: string, payload: Record<string, unknown>) => {
        posted.push(payload);
        return { sessionId: "s1" };
      },
      apiFetch: async () =>
        options.photoFails
          ? Response.json({ error: { message: "foto gagal" } }, { status: 500 })
          : Response.json({ data: {} }),
      openEdit: (id: string) => log.push(`edit:${id}`),
    }),
  );
  const form = {
    captureMode: "live", groupId: "g1", chamberId: "c1", timepointCode: "H0",
    durationMinutes: 15, shrimpTemps: ["29.4", "29.8"], shrimpWeightG: "478.5",
    photos: [new File(["x"], "a.jpg", { type: "image/jpeg" })], photoPreviews: [], photoCaptions: ["suhu-udang1-tahap1-sr"],
    err: null, busy: false,
  };
  return { hook, posted, log, form };
}

test("sesi baru mengirim suhu tiap udang dan melaporkan berhasil", async () => {
  const h = setup();
  assert.equal(await h.hook.current.handleSessionModalSubmit(h.form), true);
  assert.deepEqual(h.posted[0].shrimpTemps, [29.4, 29.8]);
  assert.equal(h.posted[0].timepointCode, "H0");
});

test("isian tidak sah tidak mengirim dan melaporkan gagal", async () => {
  const h = setup();
  assert.equal(await h.hook.current.handleSessionModalSubmit({ ...h.form, shrimpTemps: ["", "29"] }), false);
  assert.equal(h.posted.length, 0);
});

test("foto gagal setelah sesi tercipta: dilaporkan terpisah, dimuat ulang, galat ditampilkan", async () => {
  const h = setup({ photoFails: true });
  assert.equal(await h.hook.current.handleSessionModalSubmit(h.form), "photos");
  assert.equal(h.posted.length, 1);
  assert.ok(h.log.includes("error:foto gagal"));
  assert.ok(h.log.includes("refresh"));
  assert.ok(h.log.includes("edit:s1"));
  assert.ok(!h.log.includes("reset"));
});

test("rentang waktu yang mustahil dan durasi pecahan ditolak sebelum dikirim", async () => {
  const batch = {
    procuredAtUtc: "2026-01-02T00:00:00.000Z",
    sampleGroups: [{ groupId: "g1", sessions: [{ timepointCode: "H0", startedAtUtc: "2026-01-02T03:00:00.000Z" }] }],
  };
  const cases: Array<[object, RegExp | null]> = [
    [{ startTimeWib: "2026-01-02T06:00" }, /sebelum udang dibeli/],
    [{ startTimeWib: "2026-01-02T09:00" }, /setelah tahap H0/],
    [{ startTimeWib: "2026-01-02T16:00", durationMinutes: 1.555 }, /menit bulat/],
    [{ startTimeWib: "2026-01-02T16:00" }, null],
  ];
  for (const [patch, reason] of cases) {
    const h = setup({ batch });
    const form = { ...h.form, captureMode: "time_range", timepointCode: "H6", ...patch };
    h.hook.current.setSessionModal(form as never);
    h.hook.render();
    const ok = await h.hook.current.handleSessionModalSubmit(form);
    assert.equal(ok, reason === null);
    assert.equal(h.posted.length, reason ? 0 : 1);
    if (reason) assert.match(h.hook.render().sessionModal!.err!, reason);
  }
});
