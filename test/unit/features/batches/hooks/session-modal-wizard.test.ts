import assert from "node:assert/strict";
import test from "node:test";
import * as calibration from "../../../../../src/shared/calibration/calibration.ts";
import * as dataset from "../../../../../src/shared/dataset/dataset.ts";
import * as wizard from "../../../../../src/features/batches/model/batch-wizard.ts";
import * as wibInput from "../../../../../src/shared/time/wib-input.ts";
import { createReactHarness } from "../../../../helpers/react-harness.ts";

type Submit = (form: Record<string, unknown>) => Promise<boolean | "photos">;

function setup(options: { photoFails?: boolean } = {}) {
  const harness = createReactHarness();
  const { useSessionModal } = harness.load<{ useSessionModal: (o: object) => { handleSessionModalSubmit: Submit } }>(
    "src/features/batches/hooks/useSessionModal.ts",
    {
      "../../../shared/calibration/calibration.ts": calibration,
      "../../../shared/dataset/dataset.ts": dataset,
      "../model/batch-wizard.ts": wizard,
      "../../../shared/time/wib-input.ts": wibInput,
      "../components/detail-presentation.tsx": { DEFAULT_DURATION_MINS: 15, DEFAULT_DURATION_SECONDS: 900, SD_TIMEPOINTS: [], SR_TIMEPOINTS: [] },
    },
  );
  const posted: Array<Record<string, unknown>> = [];
  const log: string[] = [];
  const patches: Array<Record<string, unknown>> = [];
  const done = { mins: [1, 1], starts: [0, 60_000] };
  const hook = harness.mount(() =>
    useSessionModal({
      batch: { revisionId: "r1", sampleGroups: [] },
      batchId: "BT-1",
      nowMs: 10_000_000,
      calibRun: { g1: done },
      chambers: [],
      setBusy() {},
      setError: (message: string | null) => log.push(`error:${message}`),
      notify() {},
      refresh: () => log.push("refresh"),
      isCalibrated: () => true,
      resetCalibration: async () => void log.push("reset"),
      callJson: async (_url: string, payload: Record<string, unknown>) => {
        posted.push(payload);
        return { sessionId: "s1" };
      },
      apiFetch: async (_url: string, init?: RequestInit) =>
        (init?.method === "PATCH" && patches.push(JSON.parse(String(init.body))), options.photoFails)
          ? Response.json({ error: { message: "foto gagal" } }, { status: 500 })
          : Response.json({ data: {} }),
    }),
  );
  const form = {
    mode: "create", captureMode: "live", groupId: "g1", chamberId: "c1", timepointCode: "H0",
    durationMinutes: 15, shrimpTemps: ["29.4", "29.8"], shrimpWeightG: "478.5",
    photos: [new File(["x"], "a.jpg", { type: "image/jpeg" })], photoPreviews: [], photoCaptions: ["suhu-udang1-tahap1-sr"],
    err: null, busy: false,
  };
  return { hook, posted, patches, log, form };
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
  assert.ok(h.log.includes("reset"));
});

test("koreksi dari detail hanya mengirim field yang diubah beserta revisi dasarnya", async () => {
  const h = setup();
  const current = () => h.hook.current as unknown as {
    openSessionEdit: (g: object, s: object) => void;
    setSessionModal: (fn: (m: object) => object) => void;
    handleSessionModalSubmit: () => Promise<unknown>;
  };
  current().openSessionEdit(
    { groupId: "g1" },
    { sessionId: "s1", timepointCode: "H0", durationSeconds: 900, shrimpTempC: 5, shrimpTemps: [4, 6], shrimpWeightG: 40 },
  );
  h.hook.render();
  current().setSessionModal((m) => ({ ...m, shrimpWeightG: "41" }));
  h.hook.render();
  await current().handleSessionModalSubmit();
  assert.deepEqual(h.patches, [{ baseRevisionId: "r1", shrimpWeightG: 41 }]);
});
