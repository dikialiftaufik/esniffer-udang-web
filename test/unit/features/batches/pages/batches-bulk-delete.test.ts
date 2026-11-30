import assert from "node:assert/strict";
import test from "node:test";
import * as datetime from "../../../../../src/shared/time/datetime.ts";
import {
  createReactHarness,
  elements,
  findByType,
  stubComponent,
  textOf,
} from "../../../../helpers/react-harness.ts";

/** Server tiruan: perilaku per batch mengikuti `deleteBatch` di server. */
async function setup(kinds: Record<string, "free" | "linked" | "locked">) {
  const harness = createReactHarness();
  const remaining = new Map(Object.entries(kinds));
  const deleteRequests: Array<{ batchIds: string[]; force: boolean }> = [];
  const apiFetch = async (url: string, init?: RequestInit) => {
    if (!url.endsWith("/bulk-delete"))
      return Response.json({
        data: [...remaining.keys()].map((batchId) => ({
          batchId,
          marketSource: "Pasar",
          procuredAtUtc: "2026-10-23T23:00:00.000Z",
          shrimpCount: 10,
          totalWeightG: 480,
          lockedAt: null,
          createdAt: "2026-10-23T23:00:00.000Z",
        })),
      });
    const body = JSON.parse(String(init!.body));
    deleteRequests.push(body);
    return Response.json({
      data: (body.batchIds as string[]).map((batchId) => {
        const kind = remaining.get(batchId);
        const error = !kind
          ? `Batch "${batchId}" not found`
          : kind === "locked"
            ? `Batch "${batchId}" sudah terkunci`
            : kind === "linked" && !body.force
              ? `Batch "${batchId}" memiliki 3 data tertaut; ulangi dengan force=true untuk memutus tautan`
              : undefined;
        if (!error) remaining.delete(batchId);
        return { batchId, deleted: !error, error };
      }),
    });
  };
  const auth = { user: { role: "ADMIN" }, isLoading: false, apiFetch };
  const page = harness.load<{ default: () => unknown }>(
    "src/features/batches/pages/BatchesPage.tsx",
    {
      "next/link": stubComponent("Link"),
      "next/navigation": { useRouter: () => ({ replace() {} }) },
      "../../../components/ui/ConfirmDialog": stubComponent("ConfirmDialog"),
      "../../../components/ui/SuccessNotice": harness.load(
        "src/components/ui/SuccessNotice.tsx",
        {},
        { window: { setTimeout: () => 0 } },
      ),
      "../../../shared/time/datetime.ts": datetime,
      "../../auth/client/AuthProvider": { useAuth: () => auth },
    },
  ).default;
  const ui = harness.mount(page);
  await ui.flush();

  const checkboxes = () =>
    elements(ui.current).filter((e) => e.props.type === "checkbox");
  const listed = () =>
    checkboxes().map((e) =>
      String(e.props["aria-label"]).replace("Pilih batch ", ""),
    );
  const selected = () =>
    listed().filter((_, i) => checkboxes()[i].props.checked);
  const dialog = () =>
    findByType(ui.current, "ConfirmDialog")!.props as {
      open: boolean;
      title: string;
      message: string;
      onConfirm: () => void;
    };
  const alert = () => {
    const box = elements(ui.current).find((e) => e.props.role === "alert");
    return box ? textOf(box) : null;
  };
  const notice = () =>
    findByType(ui.current, "SuccessNotice")!.props.message as string | null;
  /** Pilih semua batch, tekan "Hapus (n)", lalu konfirmasi pertama. */
  const deleteAll = async () => {
    for (const id of listed()) {
      const box = checkboxes()[listed().indexOf(id)];
      (box.props.onChange as () => void)();
      ui.render();
    }
    const button = elements(ui.current).find(
      (e) => e.type === "button" && textOf(e).startsWith("Hapus ("),
    )!;
    (button.props.onClick as () => void)();
    ui.render();
    dialog().onConfirm();
    await ui.flush();
  };
  const confirm = async () => {
    dialog().onConfirm();
    await ui.flush();
  };
  return {
    deleteRequests,
    listed,
    selected,
    dialog,
    alert,
    notice,
    deleteAll,
    confirm,
  };
}

test("pilihan campuran: yang sudah terhapus hilang dari daftar sebelum konfirmasi kedua", async () => {
  const h = await setup({ "BT-1": "free", "BT-2": "linked" });
  await h.deleteAll();
  assert.deepEqual(h.listed(), ["BT-2"]);
  assert.deepEqual(h.selected(), ["BT-2"]);
  assert.equal(h.dialog().open, true);
  assert.match(h.dialog().message, /1 batch memiliki data tertaut \(BT-2\)/);
  assert.equal(h.notice(), "Berhasil menghapus 1 batch.");
});

test("konfirmasi kedua hanya mengirim batch tertaut, tanpa error not found", async () => {
  const h = await setup({ "BT-1": "free", "BT-2": "linked" });
  await h.deleteAll();
  await h.confirm();
  assert.deepEqual(h.deleteRequests[1], { batchIds: ["BT-2"], force: true });
  assert.equal(h.alert(), null);
  assert.deepEqual(h.listed(), []);
  assert.equal(h.notice(), "Berhasil menghapus 1 batch.");
});

test("kegagalan campuran memuat ulang daftar dan pesan error tetap tampil", async () => {
  const h = await setup({
    "BT-1": "free",
    "BT-2": "linked",
    "BT-3": "locked",
  });
  await h.deleteAll();
  assert.deepEqual(h.listed(), ["BT-2", "BT-3"]);
  assert.deepEqual(h.selected(), ["BT-2", "BT-3"]);
  assert.equal(h.dialog().open, false);
  assert.match(h.alert() ?? "", /BT-2.*data tertaut/);
  assert.match(h.alert() ?? "", /BT-3.*sudah terkunci/);
});

test("semua berhasil: daftar kosong, pilihan dibersihkan, satu pemberitahuan", async () => {
  const h = await setup({ "BT-1": "free", "BT-2": "free" });
  await h.deleteAll();
  assert.deepEqual(h.listed(), []);
  assert.equal(h.alert(), null);
  assert.equal(h.notice(), "Berhasil menghapus 2 batch.");
});

test("semua tertaut: belum ada yang terhapus, tanpa pemberitahuan sukses", async () => {
  const h = await setup({ "BT-1": "linked", "BT-2": "linked" });
  await h.deleteAll();
  assert.deepEqual(h.listed(), ["BT-1", "BT-2"]);
  assert.equal(h.notice(), null);
  assert.equal(h.dialog().open, true);
});
