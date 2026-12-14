import assert from "node:assert/strict";
import test from "node:test";
import { createReactHarness } from "../../../../helpers/react-harness.ts";
import * as model from "../../../../../src/features/batches/client/batch-list.ts";
import type { BatchListItem, BatchListMeta } from "../../../../../src/shared/dataset/batch-list.ts";

interface Api {
  state: model.ListState;
  items: BatchListItem[];
  meta: BatchListMeta | null;
  isLoading: boolean;
  error: string | null;
  set: (patch: Partial<model.ListState>) => void;
  reload: () => void;
}

const body = (ids: string[], total = ids.length, page = 1) =>
  Response.json({
    data: ids.map((batchId) => ({ batchId })),
    meta: { page, pageSize: 10, total, counts: { all: total, active: total, done: 0 } },
  });

function setup(query = "", respond: (url: string) => Promise<Response> = async () => body(["a"])) {
  const harness = createReactHarness();
  let params = new URLSearchParams(query);
  const replaced: string[] = [];
  const requests: string[] = [];
  let responder = respond;
  const apiFetch = (url: string) => {
    requests.push(url);
    return responder(url);
  };
  const router = {
    replace: (url: string) => {
      replaced.push(url);
      params = new URLSearchParams(url.split("?")[1] ?? "");
    },
  };
  const { useBatchList } = harness.load<{ useBatchList: () => Api }>(
    "src/features/batches/hooks/useBatchList.ts",
    {
      "next/navigation": {
        useRouter: () => router,
        usePathname: () => "/batches",
        useSearchParams: () => params,
      },
      "../../auth/client/AuthProvider": { useAuth: () => ({ user: { role: "ADMIN" }, apiFetch }) },
      "../client/batch-list.ts": model,
    },
    { AbortController },
  );
  const ui = harness.mount(() => useBatchList());
  return { ui, replaced, requests, setResponder: (r: typeof respond) => (responder = r) };
}

test("memuat halaman sesuai URL", async () => {
  const s = setup("q=andir&page=2", async () => body(["a"], 11, 2));
  await s.ui.flush();
  assert.equal(s.requests[0], "/api/v1/batches?page=2&q=andir&pageSize=10");
  assert.equal(s.ui.current.items.length, 1);
  assert.equal(s.ui.current.isLoading, false);
});

test("mengubah filter kembali ke halaman 1; mengubah halaman tidak", async () => {
  const s = setup("page=3", async () => body(["a"], 40, 3));
  await s.ui.flush();
  s.ui.current.set({ q: "kosambi" });
  assert.equal(s.replaced.at(-1), "/batches?q=kosambi");
  s.ui.render();
  s.ui.current.set({ page: 2 });
  assert.equal(s.replaced.at(-1), "/batches?q=kosambi&page=2");
});

test("respons lama yang datang belakangan tidak menimpa yang terbaru", async () => {
  const pending: Array<(res: Response) => void> = [];
  const s = setup("", () => new Promise<Response>((resolve) => pending.push(resolve)));
  s.ui.current.set({ q: "baru" });
  s.ui.render();
  pending[1](body(["baru"]));
  await s.ui.flush();
  pending[0](body(["lama"]));
  await s.ui.flush();
  assert.deepEqual(s.ui.current.items.map((i) => i.batchId), ["baru"]);
});

test("halaman di luar batas pindah ke halaman terakhir", async () => {
  const s = setup("page=5", async () => body([], 12, 5));
  await s.ui.flush();
  assert.equal(s.replaced.at(-1), "/batches?page=2");
});

test("galat tampil; reload mencoba lagi", async () => {
  const s = setup("", async () => new Response("x", { status: 500 }));
  await s.ui.flush();
  assert.equal(s.ui.current.error, "batchList.error");
  s.setResponder(async () => body(["a"]));
  s.ui.current.reload();
  s.ui.render();
  await s.ui.flush();
  assert.equal(s.ui.current.error, null);
  assert.equal(s.ui.current.items.length, 1);
});
