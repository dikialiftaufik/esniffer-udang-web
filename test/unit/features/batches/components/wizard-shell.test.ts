import assert from "node:assert/strict";
import test from "node:test";
import * as controls from "../../../../../src/components/ui/controls.ts";
import { i18nStub } from "../../../../helpers/i18n.ts";
import { createReactHarness, elements, textOf, type Element } from "../../../../helpers/react-harness.ts";

const DIR = "src/features/batches/components/wizard";
const icons = { Icon: () => null };
const styles = createReactHarness().load(`${DIR}/styles.ts`, {});

function render(file: string, props: unknown, extra: Record<string, unknown> = {}) {
  const harness = createReactHarness();
  const component = harness.load<{ default: (p: unknown) => Element }>(`${DIR}/${file}`, {
    "../../../../client/i18n/I18nProvider": i18nStub,
    "../../../../components/shell/dashboard/icons": icons,
    "../../../../components/ui/controls": controls,
    "./styles.ts": styles,
    ...extra,
  }).default;
  return harness.mount(() => component(props)).current;
}

test("stepper: lima tahap, tahap aktif bertanda aria-current, status berupa teks", () => {
  const picked: number[] = [];
  const tree = render("StageStepper.tsx", {
    statuses: ["filled", "filled", "active", "empty", "error"],
    current: 2,
    locked: (i: number) => i > 2,
    onSelect: (i: number) => picked.push(i),
  });
  const buttons = elements(tree).filter((e) => e.type === "button");
  assert.equal(buttons.length, 5);
  assert.deepEqual(buttons.map((b) => b.props["aria-current"]), [undefined, undefined, "step", undefined, undefined]);
  assert.deepEqual(buttons.map((b) => Boolean(b.props.disabled)), [false, false, false, true, true]);
  assert.match(textOf(buttons[0]), /Keberangkatan.*Terisi/);
  assert.match(textOf(buttons[4]), /Perlu dilengkapi/);
  (buttons[1].props.onClick as () => void)();
  assert.deepEqual(picked, [1]);
});

test("panel aksi: tombol utama tetap aktif, alasan terkunci dibacakan", () => {
  const tree = render("StageActions.tsx", {
    primaryLabel: "Simpan & lanjut",
    formId: "wizard-form",
    hint: "Lengkapi 2 tahap lagi untuk melengkapi kelompok.",
    reason: "Pilih ruang deteksi dulu.",
    onBack: () => {},
  });
  const [primary, back] = elements(tree).filter((e) => e.type === "button");
  assert.equal(primary.props.type, "submit");
  assert.equal(primary.props.form, "wizard-form");
  assert.ok(!primary.props.disabled);
  const alert = elements(tree).find((e) => e.props.role === "alert")!;
  assert.equal(primary.props["aria-describedby"], alert.props.id);
  assert.match(textOf(back), /Kembali/);
});

test("panel draf: konflik menawarkan memuat versi terbaru", () => {
  let reloaded = 0;
  const tree = render(
    "DraftPanel.tsx",
    {
      draft: {
        drafts: [], activeDraft: null, draftState: "conflict", draftNote: "Draf sudah diperbarui di perangkat lain",
        reloadDraft: async () => { reloaded += 1; }, discard: async () => {}, flushDraft: async () => {},
        resumeDraft: () => {}, startFresh: () => {}, dirty: { current: false },
      },
    },
    {
      "../../client/batch-draft.ts": { draftAgeText: () => "baru saja" },
      "../../../../components/ui/ConfirmModal": { __esModule: true, default: () => null },
    },
  );
  const reload = elements(tree).find((e) => e.type === "button" && textOf(e) === "Muat versi terbaru")!;
  (reload.props.onClick as () => void)();
  assert.equal(reloaded, 1);
});
