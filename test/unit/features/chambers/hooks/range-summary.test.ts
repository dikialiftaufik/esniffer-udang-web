import assert from "node:assert/strict";
import test from "node:test";
import { createReactHarness } from "../../../../helpers/react-harness.ts";
import * as rangeSummary from "../../../../../src/features/chambers/client/range-summary.ts";
import type { TimeWindow } from "../../../../../src/features/chambers/client/ranges.ts";
import type { StreamTick } from "../../../../../src/features/chambers/hooks/useChamberStream.ts";
import type {
  MetricSummary,
  RangeSummary,
} from "../../../../../src/shared/telemetry/summary.ts";

type Args = {
  chamberId: string;
  window: TimeWindow;
  streamTick: StreamTick | null;
  deviceId?: string | null;
};
type Result = {
  summary: RangeSummary | null;
  isLoading: boolean;
  error: string | null;
  retry: () => void;
};
type Call = {
  url: string;
  signal: AbortSignal;
  respond: (body: RangeSummary) => void;
  fail: (status: number) => void;
};

const MIN = 60_000;
const NOW = Date.parse("2026-12-09T03:00:00.000Z");
const live = (rangeMs: number, nowMs = NOW): TimeWindow => ({
  fromMs: nowMs - rangeMs,
  toMs: nowMs,
  anchor: "now",
});

const emptyMetric: MetricSummary = {
  count: 0,
  first: null,
  last: null,
  min: null,
  max: null,
  avg: null,
};
const summaryOf = (marker: string, to = NOW): RangeSummary => ({
  from: new Date(to - 15 * MIN).toISOString(),
  to: new Date(to).toISOString(),
  rows: 1,
  metrics: {
    mq137: { ...emptyMetric, count: 1, last: { value: 500, at: marker } },
    mq136: emptyMetric,
    mq4: emptyMetric,
    temp: emptyMetric,
    hum: emptyMetric,
  },
  mq137Median30s: null,
});
const markerOf = (r: RangeSummary | null) => r?.metrics.mq137.last?.at ?? null;

function tickAt(measuredAt: string, value: number, deviceId = "d"): StreamTick {
  const cell = (v: number) => ({ value: v, unit: "raw", quality: "OK" });
  return {
    historySequence: "1",
    device: { id: deviceId, mqttDeviceId: deviceId, name: deviceId },
    measuredAt,
    receivedAt: measuredAt,
    measurementTimeQuality: "SYNCED",
    values: {
      temperatureC: cell(30),
      humidityPercent: cell(60),
      mq137Raw: cell(value),
      mq136Raw: cell(value),
      mq4Raw: cell(value),
    },
  };
}

function setup(initial: Args) {
  const harness = createReactHarness();
  const calls: Call[] = [];
  const apiFetch = (url: string, init: { signal: AbortSignal }) =>
    new Promise<Response>((resolve) => {
      calls.push({
        url,
        signal: init.signal,
        respond: (data) => resolve(Response.json({ data })),
        fail: (status) => resolve(Response.json({ error: {} }, { status })),
      });
    });
  // Pewaktu palsu: tiap timer baru ditampung, dijalankan lewat `fire()`.
  const timers = new Map<number, { fn: () => void; ms: number }>();
  let timerId = 0;
  const globals = {
    setTimeout: (fn: () => void, ms: number) => {
      timers.set(++timerId, { fn, ms });
      return timerId;
    },
    clearTimeout: (id: number) => void timers.delete(id),
  };
  const polled = harness.load(
    "src/features/chambers/hooks/usePolledData.ts",
    { "../../auth/client/AuthProvider": { useAuth: () => ({ apiFetch }) } },
    globals,
  );
  const { useRangeSummary } = harness.load<{
    useRangeSummary: (args: Args) => Result;
  }>("src/features/chambers/hooks/useRangeSummary.ts", {
    "./usePolledData": polled,
    "../client/range-summary": rangeSummary,
  });
  let args = initial;
  const ui = harness.mount(() => useRangeSummary(args));
  return {
    ui,
    calls,
    timers,
    set(patch: Partial<Args>) {
      args = { ...args, ...patch };
      ui.render();
    },
    /** Menjalankan timer terjadwal (satu per satu, urutan pembuatan). */
    async fire() {
      const [id, timer] = [...timers.entries()][0];
      timers.delete(id);
      timer.fn();
      await ui.flush();
    },
  };
}

test("jawaban CH-01 yang telat tidak menimpa CH-02", async () => {
  const h = setup({ chamberId: "CH-01", window: live(15 * MIN), streamTick: null });
  assert.equal(h.calls.length, 1);
  assert.match(h.calls[0].url, /\/chambers\/CH-01\/summary\?/);

  h.set({ chamberId: "CH-02" });
  assert.equal(h.calls.length, 2);
  assert.match(h.calls[1].url, /\/chambers\/CH-02\/summary\?/);
  assert.equal(h.calls[0].signal.aborted, true);

  h.calls[1].respond(summaryOf("CH-02"));
  await h.ui.flush();
  h.calls[0].respond(summaryOf("CH-01"));
  await h.ui.flush();
  assert.equal(markerOf(h.ui.current.summary), "CH-02");
});

test("ringkasan chamber lama tidak tampil sesudah pindah chamber", async () => {
  const h = setup({ chamberId: "CH-01", window: live(15 * MIN), streamTick: null });
  assert.equal(h.ui.current.isLoading, true);
  h.calls[0].respond(summaryOf("CH-01"));
  await h.ui.flush();
  assert.equal(markerOf(h.ui.current.summary), "CH-01");
  assert.equal(h.ui.current.isLoading, false);

  h.set({ chamberId: "CH-02" });
  assert.equal(h.ui.current.summary, null);
  assert.equal(h.ui.current.isLoading, true);
});

test("pergantian rentang membatalkan permintaan dan mengambil ulang saat itu juga", async () => {
  const h = setup({ chamberId: "CH-01", window: live(15 * MIN), streamTick: null });
  h.set({ window: live(60 * MIN) });
  assert.equal(h.calls.length, 2);
  assert.equal(h.calls[0].signal.aborted, true);
  const from = new URL(h.calls[1].url, "http://x").searchParams;
  assert.equal(Date.parse(from.get("to")!) - Date.parse(from.get("from")!), 60 * MIN);
});

test("jendela live bergeser tiap detik tanpa memulai ulang siklus", async () => {
  const h = setup({ chamberId: "CH-01", window: live(15 * MIN), streamTick: null });
  for (let s = 1; s <= 5; s += 1) h.set({ window: live(15 * MIN, NOW + s * 1000) });
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].signal.aborted, false);
  h.calls[0].respond(summaryOf("a"));
  await h.ui.flush();
  // permintaan berikutnya memakai jendela terbaru
  await h.fire();
  const q = new URL(h.calls[1].url, "http://x").searchParams;
  assert.equal(q.get("to"), new Date(NOW + 5000).toISOString());
});

test("perubahan mode jendela (live ke terakhir-ada-data) mengambil ulang", async () => {
  const h = setup({ chamberId: "CH-01", window: live(15 * MIN), streamTick: null });
  h.set({
    window: { fromMs: NOW - 30 * MIN, toMs: NOW - 15 * MIN, anchor: "last-data" },
  });
  assert.equal(h.calls.length, 2);
  assert.equal(h.calls[0].signal.aborted, true);
});

test("tidak ada permintaan baru selama yang lama belum selesai", async () => {
  const h = setup({ chamberId: "CH-01", window: live(15 * MIN), streamTick: null });
  assert.equal(h.timers.size, 0, "belum ada jadwal selagi permintaan jalan");
  await h.ui.flush();
  assert.equal(h.timers.size, 0);
  assert.equal(h.calls.length, 1);

  h.calls[0].respond(summaryOf("a"));
  await h.ui.flush();
  assert.equal(h.timers.size, 1, "jadwal berikutnya dibuat setelah selesai");
  assert.equal([...h.timers.values()][0].ms, 2000);

  await h.fire();
  assert.equal(h.calls.length, 2);
  assert.equal(h.timers.size, 0, "permintaan kedua masih jalan");
});

test("selang mengikuti panjang rentang dan tetap terjadwal setelah galat", async () => {
  const h = setup({ chamberId: "CH-01", window: live(24 * 60 * MIN), streamTick: null });
  h.calls[0].fail(500);
  await h.ui.flush();
  assert.match(h.ui.current.error ?? "", /500/);
  assert.equal([...h.timers.values()][0].ms, 10_000);
});

test("retry mengambil ulang dan membersihkan galat", async () => {
  const h = setup({ chamberId: "CH-01", window: live(15 * MIN), streamTick: null });
  h.calls[0].fail(503);
  await h.ui.flush();
  assert.notEqual(h.ui.current.error, null);
  h.ui.current.retry();
  h.ui.render();
  assert.equal(h.calls.length, 2);
  assert.equal(h.ui.current.error, null);
  h.calls[1].respond(summaryOf("ok"));
  await h.ui.flush();
  assert.equal(markerOf(h.ui.current.summary), "ok");
  assert.equal(h.ui.current.error, null);
});

test("deviceId diteruskan ke permintaan", () => {
  const h = setup({
    chamberId: "CH-01",
    window: live(15 * MIN),
    streamTick: null,
    deviceId: "dev-1",
  });
  assert.equal(new URL(h.calls[0].url, "http://x").searchParams.get("deviceId"), "dev-1");
});

test("tick lebih baru langsung masuk ringkasan; tick tertinggal atau jendela riwayat tidak", async () => {
  const h = setup({ chamberId: "CH-01", window: live(15 * MIN), streamTick: null });
  h.calls[0].respond(summaryOf("a"));
  await h.ui.flush();
  assert.equal(h.ui.current.summary?.rows, 1);

  h.set({ streamTick: tickAt(new Date(NOW + 500).toISOString(), 650) });
  await h.ui.flush();
  assert.equal(h.ui.current.summary?.rows, 2);
  assert.equal(h.ui.current.summary?.metrics.mq137.last?.value, 650);

  h.set({ streamTick: tickAt(new Date(NOW - 5000).toISOString(), 1) });
  await h.ui.flush();
  assert.equal(h.ui.current.summary?.rows, 2);
});

test("tick dari perangkat lain diabaikan bila ringkasan dibatasi satu perangkat", async () => {
  const h = setup({
    chamberId: "CH-01",
    window: live(15 * MIN),
    streamTick: null,
    deviceId: "dev-1",
  });
  h.calls[0].respond(summaryOf("a"));
  await h.ui.flush();
  h.set({ streamTick: tickAt(new Date(NOW + 500).toISOString(), 650, "dev-2") });
  await h.ui.flush();
  assert.equal(h.ui.current.summary?.rows, 1);
  h.set({ streamTick: tickAt(new Date(NOW + 1000).toISOString(), 660, "dev-1") });
  await h.ui.flush();
  assert.equal(h.ui.current.summary?.rows, 2);
});

test("tick yang tiba selagi permintaan jalan tidak hilang saat jawaban datang", async () => {
  const h = setup({ chamberId: "CH-01", window: live(15 * MIN), streamTick: null });
  h.calls[0].respond(summaryOf("a"));
  await h.ui.flush();
  await h.fire();
  assert.equal(h.calls.length, 2);

  h.set({ streamTick: tickAt(new Date(NOW + 700).toISOString(), 640) });
  await h.ui.flush();
  h.calls[1].respond(summaryOf("b", NOW));
  await h.ui.flush();
  assert.equal(h.ui.current.summary?.rows, 2);
  assert.equal(h.ui.current.summary?.metrics.mq137.last?.value, 640);
});

test("jendela riwayat tidak menerima tick", async () => {
  const pinned: TimeWindow = { fromMs: NOW - 30 * MIN, toMs: NOW - 15 * MIN, anchor: "pinned" };
  const h = setup({ chamberId: "CH-01", window: pinned, streamTick: null });
  h.calls[0].respond(summaryOf("a", NOW - 15 * MIN));
  await h.ui.flush();
  h.set({ streamTick: tickAt(new Date(NOW).toISOString(), 650) });
  await h.ui.flush();
  assert.equal(h.ui.current.summary?.rows, 1);
});
