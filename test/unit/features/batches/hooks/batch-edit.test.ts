import assert from "node:assert/strict";
import test from "node:test";
import { createReactHarness } from "../../../../helpers/react-harness.ts";

type Detail = {
  editOpen: boolean;
  editError: string | null;
  notice: string | null;
  savingEdit: boolean;
  startEdit: () => void;
  closeEdit: () => void;
  saveEdit: (payload: Record<string, unknown>) => Promise<void>;
};

function setup() {
  const harness = createReactHarness();
  let respond = async (): Promise<Response> => Response.json({ data: {} });
  // Hanya PATCH yang diuji; pemuatan awal tidak dijalankan (user null).
  const auth = {
    user: null,
    isLoading: true,
    apiFetch: () => respond(),
  };
  // Pemberitahuan sukses asli, supaya yang diuji kotak yang benar-benar tampil.
  const noticeModule = harness.load(
    "src/components/ui/SuccessNotice.tsx",
    {},
    { window: { setTimeout: () => 0 } },
  );
  const { useBatchDetail } = harness.load<{ useBatchDetail: () => Detail }>(
    "src/features/batches/hooks/useBatchDetail.ts",
    {
      "next/navigation": {
        useParams: () => ({ batchId: "BT-1" }),
        useRouter: () => ({ replace() {} }),
      },
      "../../../components/ui/SuccessNotice": noticeModule,
      "../../auth/client/AuthProvider": { useAuth: () => auth },
      "./useBatchCalibration.ts": { useBatchCalibration: () => ({}) },
      "./useBatchPhotos.ts": { useBatchPhotos: () => ({}) },
      "./useEndTesting.ts": { useEndTesting: () => ({ open: false }) },
      "./useSessionModal.ts": { useSessionModal: () => ({}) },
    },
  );
  const ui = harness.mount(useBatchDetail);
  const save = async () => {
    await ui.current.saveEdit({ marketSource: "Pasar" });
    ui.render();
  };
  ui.current.startEdit();
  ui.render();
  return {
    ui,
    save,
    setRespond: (fn: typeof respond) => {
      respond = fn;
    },
  };
}

const rejected = async () =>
  Response.json({ error: { message: "Batch sudah terkunci" } }, { status: 409 });

test("gagal menyimpan perubahan tampil sebagai error, bukan pemberitahuan sukses", async () => {
  const h = setup();
  h.setRespond(rejected);
  await h.save();
  assert.equal(h.ui.current.editError, "Batch sudah terkunci");
  assert.equal(h.ui.current.notice, null);
  assert.equal(h.ui.current.editOpen, true, "isian tidak boleh hilang");
  assert.equal(h.ui.current.savingEdit, false);
});

test("respons gagal tanpa JSON memakai pesan baku, bukan galat parser", async () => {
  const h = setup();
  h.setRespond(async () => new Response("<html>", { status: 502 }));
  await h.save();
  assert.equal(h.ui.current.editError, "Gagal menyimpan perubahan");
});

test("simpan ulang yang berhasil menghapus error dan memberi pemberitahuan sukses", async () => {
  const h = setup();
  h.setRespond(rejected);
  await h.save();
  h.setRespond(async () => Response.json({ data: {} }));
  await h.save();
  assert.equal(h.ui.current.editError, null);
  assert.equal(h.ui.current.notice, "Data batch berhasil diperbarui.");
  assert.equal(h.ui.current.editOpen, false);
});

test("membatalkan form membersihkan error lama", async () => {
  const h = setup();
  h.setRespond(rejected);
  await h.save();
  h.ui.current.closeEdit();
  h.ui.render();
  h.ui.current.startEdit();
  h.ui.render();
  assert.equal(h.ui.current.editError, null);
});
