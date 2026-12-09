import assert from "node:assert/strict";
import test from "node:test";
import { createReactHarness } from "../../../../helpers/react-harness.ts";

// Polling berhenti selama tab tersembunyi dan langsung mengambil sekali saat
// tab terlihat lagi, lalu kembali ke selang biasanya.

type Result = { data: { n: number } | null; error: string | null };

function setup(intervalMs: number | null = 5000) {
  const harness = createReactHarness();
  const pending: Array<(n: number) => void> = [];
  let fetches = 0;
  const apiFetch = () => {
    fetches += 1;
    return new Promise<Response>((resolve) => {
      pending.push((n) => resolve(Response.json({ data: { n } })));
    });
  };
  const timers = new Map<number, () => void>();
  let timerId = 0;
  const listeners = new Set<() => void>();
  const document = {
    visibilityState: "visible" as "visible" | "hidden",
    addEventListener: (type: string, fn: () => void) => {
      if (type === "visibilitychange") listeners.add(fn);
    },
    removeEventListener: (type: string, fn: () => void) => {
      if (type === "visibilitychange") listeners.delete(fn);
    },
  };
  const { usePolledData } = harness.load<{
    usePolledData: (args: unknown) => Result;
  }>(
    "src/features/chambers/hooks/usePolledData.ts",
    { "../../auth/client/AuthProvider": { useAuth: () => ({ apiFetch }) } },
    {
      document,
      setTimeout: (fn: () => void) => {
        timers.set(++timerId, fn);
        return timerId;
      },
      clearTimeout: (id: number) => void timers.delete(id),
    },
  );
  const ui = harness.mount(() =>
    usePolledData({ identity: "CH-01", intervalMs, request: () => ({ url: "/x" }) }),
  );
  return {
    ui,
    fetches: () => fetches,
    timers,
    listeners,
    async respond(n: number) {
      pending.shift()!(n);
      await ui.flush();
    },
    async fireTimer() {
      const [id, fn] = [...timers.entries()][0];
      timers.delete(id);
      fn();
      await ui.flush();
    },
    async setVisibility(state: "visible" | "hidden") {
      document.visibilityState = state;
      for (const fn of [...listeners]) fn();
      await ui.flush();
    },
  };
}

test("tab tersembunyi: timer yang jatuh tempo tidak mengambil data", async () => {
  const h = setup();
  await h.respond(1);
  assert.equal(h.fetches(), 1);
  assert.equal(h.timers.size, 1);

  await h.setVisibility("hidden");
  await h.fireTimer();
  assert.equal(h.fetches(), 1);
  assert.equal(h.timers.size, 0, "tidak menjadwalkan ulang selama tersembunyi");
});

test("tab terlihat lagi: langsung sekali ambil, lalu selang biasa", async () => {
  const h = setup();
  await h.respond(1);
  await h.setVisibility("hidden");
  await h.fireTimer();

  await h.setVisibility("visible");
  assert.equal(h.fetches(), 2);
  await h.respond(2);
  assert.equal(h.ui.current.data?.n, 2);
  assert.equal(h.timers.size, 1);
  await h.fireTimer();
  assert.equal(h.fetches(), 3);
});

test("terlihat lagi sebelum timer jatuh tempo: ambil sekarang tanpa timer ganda", async () => {
  const h = setup();
  await h.respond(1);
  await h.setVisibility("hidden");
  await h.setVisibility("visible");
  assert.equal(h.fetches(), 2);
  assert.equal(h.timers.size, 0, "timer lama dibatalkan");
  await h.respond(2);
  assert.equal(h.timers.size, 1);
});

test("terlihat lagi saat permintaan masih berjalan: tidak menumpuk permintaan", async () => {
  const h = setup();
  await h.setVisibility("hidden");
  await h.setVisibility("visible");
  assert.equal(h.fetches(), 1);
});

test("unmount melepas listener visibilitychange", async () => {
  const h = setup();
  assert.equal(h.listeners.size, 1);
  h.ui.unmount();
  assert.equal(h.listeners.size, 0);
});

test("permintaan sekali (intervalMs null) tidak memasang listener", async () => {
  const h = setup(null);
  assert.equal(h.listeners.size, 0);
  await h.respond(1);
  await h.setVisibility("hidden");
  await h.setVisibility("visible");
  assert.equal(h.fetches(), 1);
});
