import assert from "node:assert/strict";
import test from "node:test";
import * as chamberName from "../../../../../src/client/i18n/chamber-name.ts";
import * as format from "../../../../../src/client/i18n/format.ts";
import * as detail from "../../../../../src/features/batches/model/detail-view.ts";
import * as view from "../../../../../src/features/batches/model/wizard-view.ts";
import * as calibration from "../../../../../src/shared/calibration/calibration.ts";
import * as dataset from "../../../../../src/shared/dataset/dataset.ts";
import * as datetime from "../../../../../src/shared/time/datetime.ts";
import { createReactHarness, elements, stubComponent, textOf, type Element } from "../../../../helpers/react-harness.ts";

const DIR = "src/features/batches/components/detail";
const styles = { ERROR: "", HINT: "", INPUT: "", LABEL: "", NOTE: "", PANEL: "", SUBTITLE: "", TITLE: "" };
const controls = { BUTTON: "", BUTTON_ACTION: "", BUTTON_DANGER: "", BUTTON_ICON: "", BUTTON_PRIMARY: "", CONTROL_ICON: 16 };
const shared = {
  "../../../../client/i18n/chamber-name.ts": chamberName,
  "../../../../components/shell/dashboard/icons": { Icon: () => null },
  "../../../../components/ui/controls": controls,
  "../../model/detail-view.ts": detail,
  "../wizard/styles.ts": styles,
};
const session = (status: string, extra: object = {}) => ({
  sessionId: "s1", status, timepointCode: "H0", elapsedHours: 0, chamberId: null, deviceId: null,
  startedAtUtc: "2026-01-01T00:00:00.000Z", endedAtUtc: null, durationSeconds: 900,
  shrimpTempC: null, shrimpWeightG: null, ...extra,
});
const group = (sessions: object[], endedAtUtc: string | null = null) => ({
  groupId: "g1", storageCondition: "room_temp", sampleShrimpCount: 4, chamberId: "c1",
  coldStorageMode: "chamber", endedAtUtc, sessions,
});

function table(sessions: object[], options: { isAdmin?: boolean; endedAtUtc?: string } = {}) {
  const harness = createReactHarness();
  const { default: Table } = harness.load<{ default: (p: object) => unknown }>(`${DIR}/StageTable.tsx`, {
    ...shared,
    "../../../../client/i18n/format": format,
    "next/link": stubComponent("Link"),
    "../../../../components/ui/PhotoThumb": stubComponent("PhotoThumb"),
    "../../../../shared/time/datetime.ts": datetime,
  });
  const tree = harness.mount(() =>
    Table({
      batch: { batchId: "BT-1", photos: [] },
      group: group(sessions, options.endedAtUtc ?? null),
      isAdmin: options.isAdmin ?? true,
      busy: false,
      chamberName: () => "",
      sessions: { deletingSession: false },
    }),
  ).current;
  const labels = elements(tree)
    .filter((e) => e.type === "button" || e.type === "a" || (typeof e.type === "function" && e.type.name === "Link"))
    .map((e) => String(e.props["aria-label"]));
  return { tree, labels };
}
const has = (labels: string[], prefix: string) => labels.some((label) => label.startsWith(prefix));

test("sesi lama berstatus locked tetap punya Hasil", () => {
  for (const status of ["complete", "locked"]) {
    const { tree, labels } = table([session(status)]);
    const result = elements(tree).find((e) => String(e.props["aria-label"]).startsWith("Hasil tahap"))!;
    assert.equal(result.props.href, "/batches/BT-1/sessions/s1");
    assert.ok(!has(labels, "Unduh CSV"));
  }
});

test("tahap incomplete: Hasil, Unduh CSV, dan Buka ulang tetap ada", () => {
  const { labels } = table([session("incomplete")]);
  assert.ok(has(labels, "Unduh CSV"));
  assert.ok(has(labels, "Buka ulang"));
  assert.ok(has(labels, "Hasil"));
});

test("buka ulang hilang setelah pengujian grup diakhiri", () => {
  const { labels } = table([session("incomplete")], { endedAtUtc: "2026-12-01T00:00:00.000Z" });
  assert.ok(!has(labels, "Buka ulang"));
});

test("VIEWER tidak mendapat Edit, Hapus, atau Buka ulang; data kosong —", () => {
  const { tree, labels } = table([session("incomplete")], { isAdmin: false });
  assert.ok(!has(labels, "Edit") && !has(labels, "Hapus") && !has(labels, "Buka ulang"));
  const cells = elements(tree).filter((e) => e.props["data-suhu-tahap"] || e.props["data-berat-tahap"]);
  assert.deepEqual(cells.map((e) => textOf(e)), ["—", "—"]);
});

function prep(sessions: object[], options: { calibrated?: boolean; endedAtUtc?: string } = {}) {
  const harness = createReactHarness();
  const { default: Prep } = harness.load<{ default: (p: object) => unknown }>(`${DIR}/PrepColumn.tsx`, {
    ...shared,
    "next/link": stubComponent("Link"),
    "../../../../shared/calibration/calibration.ts": calibration,
    "../../../../shared/dataset/dataset.ts": dataset,
    "../../model/wizard-view.ts": view,
    "../wizard/CalibrationStep": stubComponent("CalibrationStep"),
    "../wizard/ChamberStep": stubComponent("ChamberStep", { STEP_NUMBER: "" }),
    "./RunningStageCard": stubComponent("RunningStageCard"),
  });
  const run = options.calibrated ? { mins: [1, 1], starts: [0, 60_000] } : null;
  const tree = harness.mount(() =>
    Prep({
      batchId: "BT-1",
      group: group(sessions, options.endedAtUtc ?? null),
      isAdmin: true,
      busy: false,
      chambers: [],
      chamberName: () => "Chamber 1",
      deviceForChamber: () => null,
      coldChamberDraft: {},
      savingColdChamber: null,
      coldChamberErrors: {},
      sessions: {
        cleaning: {},
      },
      calibration: {
        calibRun: { g1: run }, calibWire: {}, nowMs: 10_000_000, calibBusy: null,
        calibMinsFor: () => "1", calibMetaText: () => null,
      },
    }),
  ).current;
  const named = (name: string) =>
    elements(tree).filter((e) => typeof e.type === "function" && e.type.name === name);
  const button = (label: string): Element | undefined =>
    elements(tree).find((e) => e.type === "button" && textOf(e).includes(label));
  const link = (label: string): Element | undefined =>
    elements(tree).find((e) => typeof e.type === "function" && e.type.name === "Link" && textOf(e).includes(label));
  return { named, button, link };
}

const RANGE = "/batches/BT-1/capture?kelompok=sr&mode=time_range";

test("belum kalibrasi: rekam langsung nonaktif, rentang waktu tetap bisa", () => {
  const p = prep([]);
  assert.equal(p.button("Ambil data tahap 1")!.props.disabled, true);
  assert.equal(p.link("dari rentang waktu")!.props.href, RANGE);
});

test("kalibrasi selesai: rekam langsung membuka halaman Ambil data", () => {
  const link = prep([], { calibrated: true }).link("Ambil data tahap 1")!;
  assert.equal(link.props.href, "/batches/BT-1/capture?kelompok=sr&mode=live");
});

test("tahap merekam: tanpa rekam langsung, rentang waktu tetap bisa diambil", () => {
  const p = prep([session("open")], { calibrated: true });
  assert.equal(p.named("RunningStageCard").length, 1);
  assert.ok(!p.link("Ambil data tahap"));
  assert.equal(p.link("dari rentang waktu")!.props.href, RANGE);
});

test("grup diakhiri: tanpa kalibrasi dan ambil data", () => {
  const p = prep([], { endedAtUtc: "2026-12-01T00:00:00.000Z" });
  assert.equal(p.named("CalibrationStep").length, 0);
  assert.ok(!p.link("dari rentang waktu"));
});
