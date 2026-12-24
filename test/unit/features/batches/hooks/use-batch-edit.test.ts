import assert from "node:assert/strict";
import test from "node:test";
import * as batchEdit from "../../../../../src/features/batches/model/batch-edit.ts";
import * as wizard from "../../../../../src/features/batches/model/batch-wizard.ts";
import * as wizardState from "../../../../../src/features/batches/model/wizard-state.ts";
import { createReactHarness } from "../../../../helpers/react-harness.ts";

const batch = (extra: object = {}) => ({
  batchId: "BT-1", departedAtUtc: null, procuredAtUtc: "2026-11-06T00:00:00.000Z", arrivedAtUtc: "2026-11-06T01:00:00.000Z",
  marketSource: "Ciroyom", sourceType: "market", shrimpType: "vaname", shrimpCount: 10, totalWeightG: 480, initialCondition: "dead",
  coolerTempMarketC: 2, coolerTempLabC: 3, shrimpMeasurements: [], revisionId: "r1",
  sampleGroups: [], ...extra,
});

async function setup(options: { data?: object; patchStatus?: number } = {}) {
  const harness = createReactHarness();
  const patches: Array<Record<string, unknown>> = [];
  const apiFetch = async (_url: string, init?: RequestInit) => {
    if (init?.method !== "PATCH") return Response.json({ data: batch(options.data) });
    patches.push(JSON.parse(String(init.body)));
    return options.patchStatus
      ? Response.json({ error: { message: "sudah diubah" } }, { status: options.patchStatus })
      : Response.json({ data: {} });
  };
  const load = (file: string, modules: Record<string, unknown>) => harness.load(`src/features/batches/${file}`, modules);
  const { useBatchEdit } = load("hooks/useBatchEdit.ts", {
    "../model/batch-edit.ts": batchEdit,
    "../model/batch-wizard.ts": wizard,
    "../model/wizard-state.ts": wizardState,
    "./useStageValues.ts": load("hooks/useStageValues.ts", { "../model/batch-wizard.ts": wizard, "../model/wizard-state.ts": wizardState }),
  }) as { useBatchEdit: (f: typeof apiFetch, id: string) => ReturnType<typeof import("../../../../../src/features/batches/hooks/useBatchEdit.ts").useBatchEdit> };
  const ui = harness.mount(() => useBatchEdit(apiFetch, "BT-1"));
  await ui.flush();
  const change = (patch: object) => {
    ui.current.change(patch);
    ui.render();
  };
  const save = async (confirmed?: boolean) => {
    await ui.current.save(confirmed);
    await ui.flush();
  };
  return { ui, patches, change, save };
}

test("hanya beda dan revisi dasar yang dikirim", async () => {
  const h = await setup();
  h.change({ marketSource: "Andir" });
  await h.save();
  assert.deepEqual(h.patches, [{ marketSource: "Andir", baseRevisionId: "r1" }]);
  assert.equal(h.ui.current.status, "saved");
});

test("jam pembelian tidak boleh melewati tahap yang sudah tercatat", async () => {
  const sessions = [{ sessionId: "s1", timepointCode: "H0", startedAtUtc: "2026-11-06T02:00:00.000Z" }];
  const h = await setup({ data: { sampleGroups: [{ groupId: "g1", storageCondition: "room_temp", sampleShrimpCount: 4, sessions }] } });
  h.change({ procuredAt: "2026-11-06T09:30" });
  await h.save();
  assert.equal(h.patches.length, 0);
  assert.equal(h.ui.current.errors.procuredAt, "Jam pembelian tidak boleh setelah tahap H0 dimulai.");
});

test("409 menawarkan muat ulang tanpa menghapus isian", async () => {
  const h = await setup({ patchStatus: 409 });
  h.change({ marketSource: "Andir" });
  await h.save();
  assert.equal(h.ui.current.status, "conflict");
  assert.equal(h.ui.current.values.marketSource, "Andir");
  await h.ui.current.reload();
  await h.ui.flush();
  assert.equal(h.ui.current.values.marketSource, "Ciroyom");
});

test("jumlah udang berkurang meminta konfirmasi dulu", async () => {
  const h = await setup();
  h.change({ shrimpCount: "8" });
  await h.save();
  assert.equal(h.ui.current.status, "confirmShrink");
  assert.equal(h.patches.length, 0);
  await h.save(true);
  assert.equal(h.patches[0].shrimpCount, 8);
});

test("sesudah koreksi sesi, simpan kelompok memakai revisi baru tanpa memuat ulang data orang lain", async () => {
  const h = await setup();
  h.ui.current.applySession({ revisionId: "r2", sessionId: "s1", shrimpTemps: [6], shrimpTempC: 6, shrimpWeightG: 40 });
  h.ui.render();
  h.change({ marketSource: "Andir" });
  await h.save();
  assert.equal(h.patches[0].baseRevisionId, "r2");
});
