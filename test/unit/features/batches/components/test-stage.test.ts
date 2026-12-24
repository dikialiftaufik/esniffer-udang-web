import assert from "node:assert/strict";
import test from "node:test";
import * as controls from "../../../../../src/components/ui/controls.ts";
import * as calibration from "../../../../../src/shared/calibration/calibration.ts";
import * as wizardTesting from "../../../../../src/features/batches/model/wizard-testing.ts";
import { i18nStub } from "../../../../helpers/i18n.ts";
import { createReactHarness, elements, findByType, stubComponent, textOf, type Element } from "../../../../helpers/react-harness.ts";

const DIR = "src/features/batches/components/wizard";
const styles = createReactHarness().load(`${DIR}/styles.ts`, {});
const common = {
  "../../../../client/i18n/I18nProvider": i18nStub,
  "../../../../components/shell/dashboard/icons": { Icon: () => null },
  "../../../../components/ui/controls": controls,
  "./styles.ts": styles,
};
const group = { groupId: "g1", storageCondition: "room_temp", sampleShrimpCount: 4, chamberId: null, sessions: [] };

function render(prep: object, sessions: object[] = []) {
  const harness = createReactHarness();
  const component = harness.load<{ default: (p: unknown) => Element }>(`${DIR}/TestStage.tsx`, {
    ...common,
    "../../../../shared/calibration/calibration.ts": calibration,
    "../../model/wizard-testing.ts": wizardTesting,
    "./CalibrationStep": stubComponent("CalibrationStep"),
    "./CaptureSection": stubComponent("CaptureSection"),
    "./ChamberStep": stubComponent("ChamberStep"),
    "./MeasurementRows": stubComponent("MeasurementRows"),
    "./SessionSummary": stubComponent("SessionSummary"),
  }).default;
  const g = { ...group, sessions };
  const testing = {
    prepFor: () => prep,
    formFor: () => wizardTesting.newTestForm(g as never),
    calibration: { calibRun: {}, calibMinsFor: () => "30", nowMs: 0, calibBusy: null },
    chambers: [],
    devices: [],
    error: null,
    dataCheck: null,
  };
  return harness.mount(() => component({ testing, group: g })).current;
}

const disabledAround = (tree: Element, name: string) =>
  elements(tree).find((e) => e.type === "fieldset" && findByType(e, name))!.props.disabled;

test("tanpa ruang deteksi: kalibrasi, sesi, dan hasil terkunci dengan pemberitahuan", () => {
  const tree = render({ chamber: "todo", calib1: "locked", calib2: "locked", sessionEnabled: false });
  // Kalibrasi dikunci per kartu, bukan lewat fieldset, agar tombol info tetap bisa diketuk.
  const cards = findByType(tree, "CalibrationStep")!.props.cards as { state: string }[];
  assert.ok(cards.every((card) => card.state === "locked"));
  assert.equal(disabledAround(tree, "CaptureSection"), true);
  assert.equal(disabledAround(tree, "MeasurementRows"), true);
  assert.match(textOf(tree), /Selesaikan kedua kalibrasi/);
});

test("setelah 2 dari 2 kalibrasi: sesi aktif dan pemberitahuan gembok hilang", () => {
  const tree = render({ chamber: "done", calib1: "done", calib2: "done", sessionEnabled: true });
  assert.equal(disabledAround(tree, "CaptureSection"), false);
  assert.equal(disabledAround(tree, "MeasurementRows"), false);
  assert.doesNotMatch(textOf(tree), /Selesaikan kedua kalibrasi/);
});

test("sesi yang sudah ada tampil sebagai ringkasan tanpa form", () => {
  const tree = render({ chamber: "done", calib1: "locked", calib2: "locked", sessionEnabled: false }, [{ status: "complete" }]);
  assert.ok(findByType(tree, "SessionSummary"));
  assert.ok(!findByType(tree, "ChamberStep"));
  assert.ok(!findByType(tree, "MeasurementRows"));
});

test("kalibrasi: tombol hanya aktif pada tahap yang siap, tahap 2 menunggu", () => {
  const harness = createReactHarness();
  const component = harness.load<{ default: (p: unknown) => Element }>(`${DIR}/CalibrationStep.tsx`, {
    ...common,
    "../../../../components/ui/InfoPopover": stubComponent("InfoPopover"),
    "./ChamberStep": { STEP_NUMBER: "" },
  }).default;
  const card = (state: string) => ({ state, minutes: "30", remaining: "", onMinutes() {}, onStart() {}, onRestart() {} });
  const tree = harness.mount(() => component({ cards: [card("ready"), card("locked")], busy: false })).current;
  const buttons = elements(tree).filter((e) => e.type === "button");
  assert.deepEqual(buttons.map((b) => Boolean(b.props.disabled)), [false, true]);
  assert.match(textOf(tree), /0 dari 2 kalibrasi selesai/);
  assert.match(textOf(tree), /Menunggu tahap 1 selesai/);
});

test("kotak ruang deteksi tanpa tombol simpan; ganti saat kalibrasi minta konfirmasi", () => {
  const harness = createReactHarness();
  const component = harness.load<{ default: (p: unknown) => Element }>(`${DIR}/ChamberStep.tsx`, {
    ...common,
    "../../../../client/i18n/chamber-name.ts": { chamberDisplayName: (n: string) => n },
    "../../../../components/ui/SelectField": stubComponent("SelectField"),
  }).default;
  const chosen: string[] = [];
  const ui = harness.mount(() => component({ chambers: [], value: "a", device: "esp32-001", needsConfirm: true, onChoose: (id: string) => chosen.push(id) }));
  assert.equal(elements(ui.current).filter((e) => e.type === "button").length, 0);
  const select = findByType(ui.current, "SelectField")!;
  (select.props.onChange as (value: string) => void)("b");
  ui.render();
  assert.deepEqual(chosen, []);
  const confirm = elements(ui.current).find((e) => e.type === "button" && textOf(e) === "Ganti & ulangi")!;
  (confirm.props.onClick as () => void)();
  assert.deepEqual(chosen, ["b"]);
});

test("panel tahap: klik saat terkunci menampilkan alasan tanpa mengirim", async () => {
  const harness = createReactHarness();
  const component = harness.load<{ default: (p: unknown) => Element }>(`${DIR}/TestingStages.tsx`, {
    ...common,
    "next/link": stubComponent("Link"),
    "next/navigation": { useRouter: () => ({ push() {} }) },
    "./StageActions": stubComponent("StageActions"),
    "./StageLegend": stubComponent("StageLegend"),
    "./TestStage": stubComponent("TestStage"),
  }, { requestAnimationFrame: () => 0 }).default;
  const testing = {
    groupFor: () => group,
    prepFor: () => ({ chamber: "todo", calib1: "locked", calib2: "locked", sessionEnabled: false }),
    submit: async () => "locked",
    formError: null,
    loadError: "",
    saving: false,
  };
  const ui = harness.mount(() => component({ batchId: "BT-1", step: 3, testing, onStep() {} }));
  const actions = () => findByType(ui.current, "StageActions")!.props;
  assert.equal(actions().reason, undefined);
  (actions().onPrimary as () => void)();
  await ui.flush();
  assert.match(String(actions().reason), /Selesaikan kedua kalibrasi/);
});
