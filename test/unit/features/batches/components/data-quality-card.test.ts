import assert from "node:assert/strict";
import test from "node:test";
import { createReactHarness, elements, textOf } from "../../../../helpers/react-harness.ts";
import * as format from "../../../../../src/client/i18n/format.ts";
import type { DeliveryQuality } from "../../../../../src/shared/telemetry/delivery-quality.ts";

const quality: DeliveryQuality = {
  stored: 10562,
  expected: 10800,
  completenessPct: 97.8,
  sent: 10680,
  missing: 118,
  deliveryPct: 98.9,
  medianLatencyMs: 212.4,
  latencyWithinPct: 99,
  medianIntervalMs: 500,
  maxGapMs: 3100,
  maxGapCode: "H36",
  stageCount: 4,
  stagesWithGaps: ["H36"],
};

function render(props: object) {
  const harness = createReactHarness();
  const { default: Card } = harness.load<{ default: (p: object) => unknown }>(
    "src/features/batches/components/quality/DataQualityCard.tsx",
    {
      "../../../../client/i18n/format.ts": format,
      "../../../../components/shell/dashboard/icons.tsx": { Icon: () => null },
      "../../../../components/ui/controls.ts": { BUTTON: "", CONTROL_ICON: 16 },
    },
  );
  const tree = harness.mount(() => Card({ status: "ready", onRetry() {}, ...props })).current;
  const all = elements(tree);
  const of = (type: string) => all.filter((e) => e.type === type).map((e) => textOf(e));
  return { tree, all, titles: of("dt"), rows: of("dd"), headings: of("h3") };
}

test("kelompok: judul, urutan, angka, dan keterangan sesuai desain", () => {
  const view = render({ scope: "group", quality });
  assert.deepEqual(view.headings, ["Ringkasan semua tahap"]);
  assert.deepEqual(view.titles, [
    "Kelengkapan data",
    "Keberhasilan kirim",
    "Waktu kirim",
    "Konsistensi interval",
  ]);
  assert.deepEqual(view.rows, [
    "97,8 %",
    "10.562 dari 10.800 titik",
    "98,9 %",
    "118 pembacaan gagal terkirim",
    "212 ms",
    "Median semua tahap",
    "3,1 detik",
    "Jeda terpanjang di H36",
  ]);
});

test("tahap: total pembacaan di depan, tanpa judul kelompok", () => {
  const view = render({
    scope: "stage",
    quality,
    totals: { total: 1683, baseline: 234, sample: 1449 },
  });
  assert.deepEqual(view.headings, []);
  assert.equal(view.titles[0], "Total pembacaan");
  assert.equal(view.titles.length, 5);
  assert.deepEqual(view.rows.slice(0, 2), ["1.683 titik", "234 baseline · 1.449 sampel"]);
  assert.deepEqual(view.rows.slice(2), [
    "97,8 %",
    "Terhadap durasi pengujian",
    "98,9 %",
    "118 pembacaan gagal terkirim",
    "212 ms",
    "Median tahap ini",
    "3,1 detik",
    "Jeda terpanjang antar pembacaan",
  ]);
});

test("tanpa data: empat tanda — tanpa keterangan", () => {
  assert.deepEqual(render({ scope: "group", quality: null }).rows, ["—", "—", "—", "—"]);
});

test("kelengkapan 0% tampil 0, bukan —", () => {
  const view = render({ scope: "group", quality: { ...quality, completenessPct: 0 } });
  assert.equal(view.rows[0], "0,0 %");
});

test("memuat: judul card ada, tanpa angka", () => {
  const view = render({ scope: "group", quality: null, status: "loading" });
  assert.equal(view.titles.length, 4);
  assert.deepEqual(view.rows, ["", "", "", ""]);
});

test("gagal: pesan dan tombol Coba lagi memanggil onRetry", () => {
  let retried = 0;
  const view = render({
    scope: "group",
    quality: null,
    status: "error",
    error: "Gagal memuat (500)",
    onRetry: () => {
      retried += 1;
    },
  });
  assert.equal(view.titles.length, 0);
  assert.ok(view.all.some((e) => e.props.role === "alert" && textOf(e) !== ""));
  const button = view.all.find((e) => e.type === "button")!;
  assert.match(textOf(button), /Coba lagi/);
  (button.props.onClick as () => void)();
  assert.equal(retried, 1);
});
