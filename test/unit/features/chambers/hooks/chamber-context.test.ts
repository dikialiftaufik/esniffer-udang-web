import assert from "node:assert/strict";
import test from "node:test";
import { createReactHarness } from "../../../../helpers/react-harness.ts";
import type { ChamberContext } from "../../../../../src/shared/telemetry/context.ts";

type Result = {
  context: ChamberContext | null;
  isLoading: boolean;
  error: string | null;
  retry: () => void;
};
type Call = { url: string; respond: (body: ChamberContext) => void };

const AT = Date.parse("2026-12-09T03:00:00.000Z");
const contextOf = (batchId: string): ChamberContext => ({
  batch: { batchId, marketSource: "Pasar", locked: false },
  groups: [],
  activeSession: null,
});

function setup(initial: { chamberId: string; atMs: number | null }) {
  const harness = createReactHarness();
  const calls: Call[] = [];
  const apiFetch = (url: string) =>
    new Promise<Response>((resolve) => {
      calls.push({ url, respond: (data) => resolve(Response.json({ data })) });
    });
  const timers: { fn: () => void; ms: number }[] = [];
  const polled = harness.load(
    "src/features/chambers/hooks/usePolledData.ts",
    { "../../auth/client/AuthProvider": { useAuth: () => ({ apiFetch }) } },
    {
      setTimeout: (fn: () => void, ms: number) => timers.push({ fn, ms }),
      clearTimeout: () => {},
    },
  );
  const { useChamberContext } = harness.load<{
    useChamberContext: (chamberId: string, atMs: number | null) => Result;
  }>("src/features/chambers/hooks/useChamberContext.ts", {
    "./usePolledData": polled,
  });
  let args = initial;
  const ui = harness.mount(() => useChamberContext(args.chamberId, args.atMs));
  return {
    ui,
    calls,
    timers,
    set(next: typeof args) {
      args = next;
      ui.render();
    },
  };
}

test("live: tanpa parameter at dan diambil ulang tiap 15 detik", async () => {
  const h = setup({ chamberId: "CH-01", atMs: null });
  assert.equal(h.calls[0].url, "/api/v1/chambers/CH-01/context");
  h.calls[0].respond(contextOf("B-1"));
  await h.ui.flush();
  assert.equal(h.ui.current.context?.batch?.batchId, "B-1");
  assert.equal(h.timers.length, 1);
  assert.equal(h.timers[0].ms, 15_000);
});

test("riwayat: at dikirim sebagai ISO dan tidak diambil ulang", async () => {
  const h = setup({ chamberId: "CH-01", atMs: AT });
  assert.equal(
    h.calls[0].url,
    `/api/v1/chambers/CH-01/context?at=${encodeURIComponent("2026-12-09T03:00:00.000Z")}`,
  );
  h.calls[0].respond(contextOf("B-1"));
  await h.ui.flush();
  assert.equal(h.timers.length, 0);
});

test("konteks chamber lama tidak tampil sesudah pindah, jawaban telat dibuang", async () => {
  const h = setup({ chamberId: "CH-01", atMs: null });
  h.calls[0].respond(contextOf("B-1"));
  await h.ui.flush();
  h.set({ chamberId: "CH-02", atMs: null });
  const batchId = () => h.ui.current.context?.batch?.batchId ?? null;
  assert.equal(batchId(), null);
  assert.equal(h.ui.current.isLoading, true);
  h.calls[1].respond(contextOf("B-2"));
  await h.ui.flush();
  assert.equal(batchId(), "B-2");
});

test("pindah waktu acuan mengambil ulang untuk waktu itu", async () => {
  const h = setup({ chamberId: "CH-01", atMs: null });
  h.set({ chamberId: "CH-01", atMs: AT });
  assert.equal(h.calls.length, 2);
  assert.match(h.calls[1].url, /at=2026-12-09/);
});
