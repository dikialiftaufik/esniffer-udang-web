import assert from "node:assert/strict";
import test from "node:test";
import { createReactHarness } from "../../../../helpers/react-harness.ts";

type Detail = { error: string | null; reload: () => void };

function mount() {
  const harness = createReactHarness();
  const server = { ok: true };
  let fail: (message: string) => void = () => {};
  let poll: () => void = () => {};
  const auth = {
    user: { role: "ADMIN" },
    isLoading: false,
    apiFetch: async (url: string) => ({
      ok: server.ok || !url.includes("/batches/"),
      status: server.ok ? 200 : 500,
      json: async () => ({ data: url.includes("/batches/") ? { batchId: "BT-1", sampleGroups: [] } : [] }),
    }),
  };
  const { useBatchDetail } = harness.load<{ useBatchDetail: () => Detail }>(
    "src/features/batches/hooks/useBatchDetail.ts",
    {
      "next/navigation": { useParams: () => ({ batchId: "BT-1" }), useRouter: () => ({ replace() {} }) },
      "../../../components/ui/SuccessNotice": {
        useSuccessNotice: () => ({ message: null, notify() {}, dismiss() {} }),
      },
      "../../auth/client/AuthProvider": { useAuth: () => auth },
      "./useBatchCalibration.ts": { useBatchCalibration: () => ({}) },
      "./useBatchPhotos.ts": {
        useBatchPhotos: ({ setError }: { setError: (message: string) => void }) => {
          fail = setError;
          return {};
        },
      },
      "./useEndTesting.ts": { useEndTesting: () => ({ open: false }) },
      "../client/result-flash.ts": { setResultFlash() {}, peekResultFlash: () => null },
      "./useStageLifecycle.ts": { useStageLifecycle: () => ({}) },
    },
    {
      document: { visibilityState: "visible", addEventListener() {}, removeEventListener() {} },
      window: { addEventListener() {}, removeEventListener() {} },
      setInterval: (run: () => void) => {
        poll = run;
        return 1;
      },
      clearInterval() {},
    },
  );
  const hook = harness.mount(() => useBatchDetail());
  return { hook, server, fail: (message: string) => fail(message), poll: () => poll() };
}

test("muat ulang latar tidak menghapus galat aksi; Coba lagi menghapusnya", async () => {
  const d = mount();
  await d.hook.flush();
  d.fail("Gagal upload foto");
  d.poll();
  assert.equal((await d.hook.flush()).error, "Gagal upload foto");
  d.hook.current.reload();
  assert.equal((await d.hook.flush()).error, null);
});

test("galat muat hilang sendiri sesudah muat ulang berhasil", async () => {
  const d = mount();
  await d.hook.flush();
  d.server.ok = false;
  d.poll();
  assert.equal((await d.hook.flush()).error, "Gagal memuat (500)");
  d.server.ok = true;
  d.poll();
  assert.equal((await d.hook.flush()).error, null);
});
