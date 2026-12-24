import assert from "node:assert/strict";
import test from "node:test";
import * as photoQueue from "../../../../../src/features/batches/client/photo-queue.ts";
import * as wizard from "../../../../../src/features/batches/model/batch-wizard.ts";
import * as wizardTesting from "../../../../../src/features/batches/model/wizard-testing.ts";
import * as wizardView from "../../../../../src/features/batches/model/wizard-view.ts";
import * as calibration from "../../../../../src/shared/calibration/calibration.ts";
import * as dataset from "../../../../../src/shared/dataset/dataset.ts";
import * as stageOrder from "../../../../../src/shared/dataset/stage-order.ts";
import * as wibInput from "../../../../../src/shared/time/wib-input.ts";
import { createReactHarness } from "../../../../helpers/react-harness.ts";

type Group = Parameters<typeof wizardTesting.newTestForm>[0];
type Testing = {
  error: string | null;
  groupFor: (storage: "room_temp") => Group | null;
  changeForm: (group: Group, patch: () => object) => void;
  submit: (group: Group) => Promise<string>;
};

/** Hook wizard asli memakai `useSessionModal` asli, tanpa `openResult`. */
async function mount(sessions: object[]) {
  const harness = createReactHarness();
  const shared = {
    "../../../shared/time/wib-input.ts": wibInput,
    "../model/wizard-view.ts": wizardView,
  };
  const sessionModal = harness.load("src/features/batches/hooks/useSessionModal.ts", {
    "../../../shared/calibration/calibration.ts": calibration,
    "../../../shared/dataset/dataset.ts": dataset,
    "../../../shared/dataset/stage-order.ts": stageOrder,
    "../../../shared/time/wib-input.ts": wibInput,
    "../model/batch-wizard.ts": wizard,
    "../client/photo-queue.ts": photoQueue,
  });
  const lifecycle = harness.load("src/features/batches/hooks/useStageLifecycle.ts", {});
  const nowMs = Date.now();
  const calib = {
    calibRun: { g1: { mins: [1, 1], starts: [nowMs - 180_000, nowMs - 90_000] } },
    nowMs,
    isCalibrated: () => true,
    resetCalibration: async () => {},
  };
  const { useWizardTesting } = harness.load<{ useWizardTesting: (...args: unknown[]) => Testing }>(
    "src/features/batches/hooks/useWizardTesting.ts",
    {
      ...shared,
      "../model/wizard-testing.ts": wizardTesting,
      "./useBatchCalibration.ts": { useBatchCalibration: () => calib },
      "./useSessionModal.ts": sessionModal,
      "./useStageLifecycle.ts": lifecycle,
    },
  );
  const posts: string[] = [];
  const group = { groupId: "g1", storageCondition: "room_temp", sampleShrimpCount: 4, chamberId: "c1", coldStorageMode: "chamber", sessions };
  const apiFetch = async (url: string, init?: RequestInit) => {
    if (init?.method === "POST") {
      posts.push(url);
      group.sessions = [{ sessionId: "s1", timepointCode: "H0", status: "complete" }];
      return new Response(JSON.stringify({ data: { sessionId: "s1" }, meta: { linkedReadings: 3 } }));
    }
    const data = url.includes("/batches/") ? { batchId: "BT-1", sampleGroups: [{ ...group }] } : [];
    return new Response(JSON.stringify({ data }));
  };
  const user = { role: "ADMIN" };
  const ui = harness.mount(() => useWizardTesting(apiFetch, user, "BT-1"));
  await ui.flush();
  await ui.flush();
  return { ui, posts };
}

test("wizard: selesai otomatis hanya sekali mengirim dan tanpa galat", async () => {
  const { ui, posts } = await mount([
    { sessionId: "s1", timepointCode: "H0", status: "open", startedAtUtc: "2020-01-01T00:00:00.000Z", durationSeconds: 900 },
  ]);
  assert.deepEqual(posts, ["/api/v1/sessions/s1/complete"]);
  assert.equal(ui.current.error, null);
});

test("wizard: simpan rentang waktu berhasil tanpa halaman Hasil", async () => {
  const { ui, posts } = await mount([]);
  const group = ui.current.groupFor("room_temp")!;
  ui.current.changeForm(group, () => ({
    captureMode: "time_range",
    startTimeWib: "2020-10-24T20:10",
    temps: ["5", "5", "5", "5"],
    weight: "400",
  }));
  ui.render();
  assert.equal(await ui.current.submit(group), "saved");
  assert.deepEqual(posts, ["/api/v1/groups/g1/sessions"]);
});
