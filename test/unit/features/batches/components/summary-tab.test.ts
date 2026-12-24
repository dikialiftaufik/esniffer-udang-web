import assert from "node:assert/strict";
import test from "node:test";
import * as format from "../../../../../src/client/i18n/format.ts";
import * as list from "../../../../../src/features/batches/client/batch-list.ts";
import * as wizard from "../../../../../src/features/batches/model/batch-wizard.ts";
import * as detail from "../../../../../src/features/batches/model/detail-view.ts";
import * as view from "../../../../../src/features/batches/model/wizard-view.ts";
import { createReactHarness, elements, stubComponent, textOf, type Element } from "../../../../helpers/react-harness.ts";

const DIR = "src/features/batches/components/detail";
const styles = { BOX: "", CARD: "", PANEL: "", TITLE: "", SUBTITLE: "", LABEL: "", INPUT: "" };
const controls = { BUTTON: "", BUTTON_DANGER: "", BUTTON_PRIMARY: "", CONTROL_ICON: 16 };

/** Jalankan komponen anak agar seluruh pohon bisa diperiksa. */
function expand(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(expand);
  if (!node || typeof node !== "object" || !("props" in node)) return node;
  const element = node as Element;
  if (typeof element.type === "function") return expand(element.type(element.props));
  return { type: element.type, props: { ...element.props, children: expand(element.props.children) } };
}

const batch = {
  batchId: "BT-1",
  departedAtUtc: null,
  departureLocation: null,
  buyerName: null,
  buyerEmail: "pembeli@example.com",
  shrimpMeasurements: [] as object[],
  procuredAtUtc: "2026-01-01T00:00:00.000Z",
  arrivedAtUtc: "2026-01-01T01:07:00.000Z",
  marketSource: "Lokasi A",
  sourceType: "market",
  shrimpType: null,
  shrimpCount: 8,
  totalWeightG: null,
  shrimpLengthCm: null,
  initialCondition: "dead",
  initialTempC: null,
  coolerTempDepartureC: null,
  coolerTempMarketC: 3.9,
  coolerTempLabC: 4,
  iceToShrimpRatio: "",
  rejectionNotes: null,
  photos: [],
  sampleGroups: [],
};

function renderTab(data: object, isAdmin: boolean) {
  const harness = createReactHarness();
  const shared = {
    "../../../../client/i18n/format": format,
    "../../model/detail-view.ts": detail,
    "../wizard/styles.ts": styles,
    "../../../../components/shell/dashboard/icons": { Icon: () => null },
  };
  const journey = harness.load(`${DIR}/JourneyCards.tsx`, {
    ...shared,
    "../../model/batch-wizard.ts": wizard,
    "../../model/wizard-view.ts": view,
  });
  const table = harness.load(`${DIR}/ShrimpTable.tsx`, shared);
  const { default: Tab } = harness.load<{ default: (p: object) => unknown }>(`${DIR}/SummaryTab.tsx`, {
    ...shared,
    "../../model/batch-wizard.ts": wizard,
    "../../client/batch-list.ts": list,
    "./JourneyCards": journey,
    "./ShrimpTable": table,
    "./SummaryActions": stubComponent("SummaryActions"),
  });
  return harness.mount(() => expand(Tab({ batch: data, isAdmin, apiFetch: () => {} }))).current;
}

test("email pembeli hanya tampil untuk ADMIN", () => {
  assert.match(textOf(renderTab(batch, true)), /pembeli@example\.com/);
  assert.doesNotMatch(textOf(renderTab(batch, false)), /pembeli@example\.com|Email pembeli/);
});

test("nilai null tampil —, bukan 0", () => {
  const cells = elements(renderTab(batch, false)).filter((e) => e.type === "dd").map((e) => textOf(e));
  assert.ok(cells.includes("—"));
  assert.ok(!cells.includes("0 g"));
});

test("lokasi pembelian menyatukan jenis dan nama, tanpa mengulang jenisnya", () => {
  const cells = (marketSource: string) =>
    elements(renderTab({ ...batch, marketSource }, false)).filter((e) => e.type === "dd").map((e) => textOf(e));
  assert.ok(cells("baru").includes("Pasar baru"));
  assert.ok(cells("Pasar Baru").includes("Pasar Baru"));
});

test("suhu cool box 4 °C atau lebih ditandai Di luar acuan", () => {
  const marks = (data: object) => textOf(renderTab(data, false)).split("Di luar acuan").length - 1;
  assert.equal(marks(batch), 1);
  assert.equal(marks({ ...batch, coolerTempLabC: 3.9 }), 0);
});

test("jumlah total udang di luar acuan tetap diberi peringatan", () => {
  assert.match(textOf(renderTab({ ...batch, shrimpCount: 12 }, false)), /Di luar acuan 1–10 ekor/);
  assert.doesNotMatch(textOf(renderTab(batch, false)), /1–10 ekor/);
});

test("tabel per udang hanya dirender bila ada barisnya", () => {
  const tables = (data: object) => elements(renderTab(data, false)).filter((e) => e.props.role === "region").length;
  assert.equal(tables(batch), 0);
  assert.equal(
    tables({ ...batch, shrimpMeasurements: [{ no: 1, tempC: 4.8, lengthCm: null, visualCheck: "normal" }] }),
    1,
  );
});

function mountDialog(response: { ok: boolean; message?: string; offline?: boolean }) {
  const harness = createReactHarness();
  const { default: Dialog } = harness.load<{ default: (p: object) => unknown }>(`${DIR}/DeleteBatchDialog.tsx`, {
    "../../../../components/shell/dashboard/icons": { Icon: () => null },
    "../../../../components/ui/controls": controls,
    "../../../../components/ui/ModalShell": stubComponent("ModalShell"),
    "../../../../components/ui/SuccessModal": { SuccessBody: () => null },
    "../wizard/styles.ts": styles,
  });
  const calls: [string, string | undefined][] = [];
  const instance = harness.mount(() =>
    Dialog({
      batchId: "BT-1",
      stageCount: 2,
      photoCount: 3,
      apiFetch: async (url: string, init?: RequestInit) => {
        calls.push([url, init?.method]);
        if (response.offline) throw new TypeError("Failed to fetch");
        return { ok: response.ok, json: async () => ({ error: { message: response.message } }) };
      },
      onCancel: () => {},
      onDeleted: () => {},
    }),
  );
  const find = (type: string) => elements(instance.current).find((e) => e.type === type)!;
  const type = (value: string) => {
    (find("input").props.onChange as (e: object) => void)({ target: { value } });
    instance.render();
  };
  const submit = async () => {
    (find("form").props.onSubmit as (e: object) => void)({ preventDefault() {} });
    await instance.flush();
  };
  const confirm = () => elements(instance.current).find((e) => e.type === "button" && e.props.type === "submit")!;
  return { instance, calls, type, submit, confirm };
}

test("hapus: kode harus persis, lalu mengirim force dan confirm", async () => {
  const d = mountDialog({ ok: true });
  assert.match(textOf(d.instance.current), /2 tahap pengujian, 3 foto/);
  d.type("bt-1");
  assert.equal(d.confirm().props.disabled, true);
  await d.submit();
  assert.deepEqual(d.calls, []);
  d.type("BT-1");
  assert.equal(d.confirm().props.disabled, false);
  await d.submit();
  assert.deepEqual(d.calls, [["/api/v1/batches/BT-1?force=true&confirm=BT-1", "DELETE"]]);
});

test("hapus gagal: pesan server tampil, form tetap ada", async () => {
  const d = mountDialog({ ok: false, message: "Batch tidak ditemukan" });
  d.type("BT-1");
  await d.submit();
  assert.match(textOf(d.instance.current), /Batch tidak ditemukan/);
  assert.equal(d.confirm().props.disabled, false);
});

test("hapus tanpa jaringan: pesan gagal hapus, bukan galat browser", async () => {
  const d = mountDialog({ ok: false, offline: true });
  d.type("BT-1");
  await d.submit();
  assert.match(textOf(d.instance.current), /Gagal menghapus kelompok/);
  assert.doesNotMatch(textOf(d.instance.current), /Failed to fetch/);
});
