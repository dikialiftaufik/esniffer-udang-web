import assert from "node:assert/strict";
import test from "node:test";
import * as controls from "../../../../../src/components/ui/controls.ts";
import * as wizard from "../../../../../src/features/batches/model/batch-wizard.ts";
import * as wizardState from "../../../../../src/features/batches/model/wizard-state.ts";
import * as view from "../../../../../src/features/batches/model/wizard-view.ts";
import * as dataset from "../../../../../src/shared/dataset/dataset.ts";
import { i18nStub } from "../../../../helpers/i18n.ts";
import { createReactHarness, elements, stubComponent, textOf, type Element } from "../../../../helpers/react-harness.ts";

const DIR = "src/features/batches/components";
const styles = createReactHarness().load(`${DIR}/wizard/styles.ts`, {});
const field = createReactHarness().load<Record<string, unknown>>(`${DIR}/wizard/WizardField.tsx`, {
  "../../../../client/i18n/I18nProvider": i18nStub,
  "../../model/wizard-view.ts": view,
  "../../../../components/ui/DateTimePicker": stubComponent("DateTimePicker"),
  "../../../../components/ui/SelectField": stubComponent("SelectField"),
  "./styles.ts": styles,
});

/** Muat satu tahap dan uraikan komponen field supaya isinya bisa diperiksa. */
function render(file: string, values: Partial<wizardState.FormValues>) {
  const harness = createReactHarness();
  const component = harness.load<{ default: (p: unknown) => Element }>(`${DIR}/wizard/${file}`, {
    "../../../../client/i18n/I18nProvider": i18nStub,
    "../../../../components/ui/controls": controls,
    "../../../../shared/dataset/dataset.ts": dataset,
    "../../model/batch-wizard.ts": wizard,
    "../../model/wizard-view.ts": view,
    "../BatchPhotoPicker": stubComponent("BatchPhotoPicker"),
    "../ShrimpMeasurementFields": stubComponent("ShrimpMeasurementFields"),
    "./WizardField.tsx": field,
    "./styles.ts": styles,
  }).default;
  return harness.mount(() =>
    component({ values: { ...wizardState.defaults(), ...values }, errors: {}, change() {}, setCount() {}, setRow() {}, mode: "create" }),
  ).current;
}

const ids = (tree: Element) =>
  elements(tree).filter((e) => typeof e.props.id === "string" && typeof e.type === "function").map((e) => e.props.id);

test("tahap 1: urutan field sesuai desain, email bertipe email dan opsional", () => {
  const tree = render("DepartureStage.tsx", {});
  assert.deepEqual(ids(tree), ["departedAt", "coolerDeparture", "departureLocation", "sourceType", "marketSource", "buyerName", "buyerEmail"]);
  const email = elements(tree).find((e) => e.props.id === "buyerEmail")!;
  assert.equal(email.props.type, "email");
  assert.equal(email.props.optional, true);
});

test("tahap 3: durasi dihitung dari berangkat dan — bila belum lengkap", () => {
  const value = (tree: Element) => elements(tree).find((e) => e.props.id === "duration")!.props.value;
  const full = render("ArrivalStage.tsx", { departedAt: "2026-12-22T05:00", arrivedAt: "2026-12-22T07:25" });
  assert.equal(value(full), "2 jam 25 menit");
  assert.equal(value(render("ArrivalStage.tsx", { departedAt: "" })), "—");
});

test("tahap 3: centang deviasi hanya bila lebih dari 3 jam", () => {
  const checkbox = (arrivedAt: string) =>
    elements(render("ArrivalStage.tsx", { departedAt: "2026-12-22T05:00", arrivedAt })).find((e) => e.props.type === "checkbox");
  assert.ok(!checkbox("2026-12-22T08:00"));
  assert.ok(checkbox("2026-12-22T08:01"));
});

test("tabel per udang: kolom temuan visual dengan satu pilihan per ekor", () => {
  const harness = createReactHarness();
  const table = harness.load<{ default: (p: unknown) => Element }>(`${DIR}/ShrimpMeasurementFields.tsx`, {
    "../../../client/i18n/I18nProvider": i18nStub,
    "../../../components/ui/SelectField": stubComponent("SelectField"),
    "../model/batch-wizard.ts": wizard,
    "../model/wizard-view.ts": view,
    "./wizard/styles.ts": styles,
  }).default;
  const changes: unknown[] = [];
  const tree = harness.mount(() =>
    table({ count: 2, temperatures: ["2", "3"], lengths: ["10", "11"], visuals: ["melanosis"], fallbackVisual: "normal", errors: {}, onChangeRow: (i: number, p: object) => changes.push([i, p]) }),
  ).current;
  assert.match(textOf(tree), /Temuan visual/);
  const selects = elements(tree).filter((e) => typeof e.type === "function" && e.type.name === "SelectField");
  assert.deepEqual(selects.map((s) => s.props.value), ["melanosis", "normal"]);
  assert.equal(selects[1].props.ariaLabel, "Temuan visual udang ke-2");
  (selects[1].props.onChange as (value: string) => void)("damaged");
  assert.deepEqual(changes, [[1, { visual: "damaged" }]]);
});
