import assert from "node:assert/strict";
import test from "node:test";
import { createReactHarness, elements, textOf, type Element } from "../../../../helpers/react-harness.ts";
import * as model from "../../../../../src/features/batches/client/batch-list.ts";
import { formatLongDate } from "../../../../../src/client/i18n/format.ts";
import { translate } from "../../../../../src/client/i18n/translate.ts";

const t = (key: string, params?: Record<string, string | number>) =>
  translate("id", key as never, params);
const stage = (over: object = {}) => ({ done: 9, total: 9, percent: 100, openStage: null, complete: true, ...over });
const item = (over: object = {}) => ({
  batchId: "BT-20261106-01",
  marketSource: "Pasar Andir",
  sourceType: "market",
  procuredAtUtc: "2026-11-05T23:30:00.000Z",
  status: "active",
  room: stage({ done: 2, percent: 22, openStage: 3, complete: false }),
  cold: stage({ done: 0, total: 7, percent: 0 }),
  ...over,
});

/** Merender komponen fungsi bersarang sampai menjadi elemen DOM biasa. */
function expand(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(expand);
  if (!node || typeof node !== "object" || !("props" in node)) return node;
  const el = node as Element;
  if (typeof el.type === "function") return expand((el.type as (p: object) => unknown)(el.props));
  return { ...el, props: { ...el.props, children: expand(el.props.children) } };
}

function render(props: Record<string, unknown> = {}) {
  const harness = createReactHarness();
  const i18n = { "../../../../client/i18n/I18nProvider": { useI18n: () => ({ t, locale: "id" }) } };
  const icons = { "../../../../components/shell/dashboard/icons": { Icon: () => null } };
  const cell = harness.load("src/features/batches/components/list/StageProgressCell.tsx", {
    ...i18n,
    "../../client/batch-list.ts": model,
  });
  const { default: Table } = harness.load<{ default: (p: object) => unknown }>(
    "src/features/batches/components/list/BatchTable.tsx",
    {
      ...i18n,
      ...icons,
      "../../client/batch-list.ts": model,
      "next/link": { __esModule: true, default: (p: object) => ({ type: "a", props: p }) },
      "../../../../client/i18n/format": { formatLongDate },
      "../../../../components/ui/controls": { BUTTON: "secondary", BUTTON_PRIMARY: "primary", CONTROL_ICON: 16 },
      "./StageProgressCell": cell,
    },
  );
  const sorted: string[] = [];
  const tree = expand(
    Table({
      items: [item()],
      state: model.readListState(new URLSearchParams()),
      isAdmin: true,
      onSort: (column: string) => sorted.push(column),
      ...props,
    }),
  );
  const all = () => elements(tree);
  return { tree, all, sorted, links: () => all().filter((e) => e.type === "a") };
}

test("baris: tanggal WIB panjang, tahap berjalan, tidak diuji, tanpa batch ID", () => {
  const r = render();
  const text = textOf(r.tree);
  assert.match(text, /6 November 2026/);
  assert.match(text, /Tahap 3 berjalan/);
  assert.match(text, /Tidak diuji/);
  assert.doesNotMatch(text, /BT-20261106-01/);
  const bars = r.all().filter((e) => e.props.role === "progressbar");
  assert.equal(bars.length, 1, "sel tidak diuji tanpa bar");
  assert.equal(bars[0].props["aria-valuenow"], 22);
});

test("nama lokasi diawali jenis sumber", () => {
  assert.match(textOf(render({ items: [item({ marketSource: "Ciroyom" })] }).tree), /Pasar Ciroyom/);
  assert.doesNotMatch(textOf(render().tree), /Pasar Pasar/);
});

test("nomor baris melanjutkan antarhalaman", () => {
  const r = render({ state: model.readListState(new URLSearchParams("page=2")), items: [item()] });
  const first = r.all().find((e) => e.type === "td")!;
  assert.equal(textOf(first), "11");
});

test("aksi: admin aktif Lanjutkan; selesai dan viewer Lihat; tautan ke halaman detail lama", () => {
  const active = render();
  assert.equal(textOf(active.links()[0]), "Lanjutkan");
  assert.equal(active.links()[0].props.href, "/batches/BT-20261106-01");
  assert.equal(textOf(render({ items: [item({ status: "done" })] }).links().at(-1)), "Lihat");
  assert.equal(textOf(render({ isAdmin: false }).links()[0]), "Lihat");
});

test("urutan: aria-sort pada kolom tanggal secara bawaan; klik judul memanggil onSort", () => {
  const r = render();
  const headers = r.all().filter((e) => e.type === "th" && e.props.scope === "col");
  const sorted = headers.filter((h) => h.props["aria-sort"] && h.props["aria-sort"] !== "none");
  assert.equal(sorted.length, 1);
  assert.equal(sorted[0].props["aria-sort"], "descending");
  assert.match(textOf(sorted[0]), /Tanggal pembelian/);
  const location = r.all().find((e) => e.type === "button" && textOf(e).includes("Nama lokasi"))!;
  (location.props.onClick as () => void)();
  assert.deepEqual(r.sorted, ["location"]);
});

test("aksi Edit hanya pada kelompok selesai untuk ADMIN", () => {
  const edit = (r: ReturnType<typeof render>) => r.links().filter((l) => textOf(l) === "Edit");
  assert.equal(edit(render({ items: [item({ status: "done" })] }))[0].props.href, "/batches/BT-20261106-01/edit");
  assert.equal(edit(render()).length, 0);
  assert.equal(edit(render({ items: [item({ status: "done" })], isAdmin: false })).length, 0);
});
