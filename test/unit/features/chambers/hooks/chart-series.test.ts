import assert from "node:assert/strict";
import test from "node:test";
import { createReactHarness } from "../../../../helpers/react-harness.ts";
import * as ranges from "../../../../../src/features/chambers/client/ranges.ts";
import * as rangeSummary from "../../../../../src/features/chambers/client/range-summary.ts";
import * as series from "../../../../../src/features/chambers/client/series.ts";
import type { StreamTick } from "../../../../../src/features/chambers/hooks/useChamberStream.ts";

type Args = {
  chamberId: string;
  rangeMs: number;
  pinned: { from: string; to: string } | null;
  streamTick: StreamTick | null;
  deviceId?: string | null;
};
type Result = { buffer: series.SeriesBuffer; stepMs: number };

const NOW = Date.parse("2026-12-09T03:00:00.250Z");
const MIN = 60_000;
const DAY = 24 * 60 * MIN;

function tickAt(measuredAt: string, v: number, deviceId = "d"): StreamTick {
  const cell = (value: number) => ({ value, unit: "raw", quality: "OK" });
  return {
    historySequence: "1",
    device: { id: deviceId, mqttDeviceId: deviceId, name: deviceId },
    measuredAt,
    receivedAt: measuredAt,
    measurementTimeQuality: "SYNCED",
    values: {
      temperatureC: cell(30),
      humidityPercent: cell(60),
      mq137Raw: cell(v),
      mq136Raw: cell(v),
      mq4Raw: cell(v),
    },
  };
}

function setup(initial: Args) {
  const harness = createReactHarness();
  const urls: URL[] = [];
  const apiFetch = async (url: string) => {
    urls.push(new URL(url, "http://x"));
    return Response.json({ data: { startMs: 0, stepMs: 500, i: [] } });
  };
  let interval: (() => void) | null = null;
  const globals = {
    setInterval: (fn: () => void) => {
      interval = fn;
      return 1;
    },
    clearInterval: () => {},
    document: {
      hidden: false,
      addEventListener() {},
      removeEventListener() {},
    },
  };
  const { useChartSeries } = harness.load<{
    useChartSeries: (args: Args) => Result;
  }>(
    "src/features/chambers/hooks/useChartSeries.ts",
    {
      "../../../client/client-clock": { serverNowMs: () => NOW },
      "../../../client/useServerNow": { useServerNow: () => NOW },
      "../../auth/client/AuthProvider": { useAuth: () => ({ apiFetch }) },
      "../client/series": series,
      "../client/ranges": ranges,
      "../client/range-summary": rangeSummary,
    },
    globals,
  );
  let args = initial;
  const ui = harness.mount(() => useChartSeries(args));
  return {
    ui,
    urls,
    set(patch: Partial<Args>) {
      args = { ...args, ...patch };
      ui.render();
    },
    runIncremental: async () => {
      interval?.();
      await ui.flush();
    },
  };
}

const base: Args = { chamberId: "CH-01", rangeMs: 15 * MIN, pinned: null, streamTick: null };

test("fetch meminta kelima metrik dengan bucket sesuai rentang", async () => {
  const h = setup(base);
  await h.ui.flush();
  const q = h.urls[0].searchParams;
  assert.equal(q.get("metrics"), "mq137Raw,mq136Raw,mq4Raw,temperatureC,humidityPercent");
  assert.equal(q.get("bucket"), "500ms");
  assert.equal(h.ui.current.stepMs, 500);

  h.set({ rangeMs: 7 * DAY });
  await h.ui.flush();
  assert.equal(h.urls.at(-1)!.searchParams.get("bucket"), "5s");
  assert.equal(h.ui.current.stepMs, 5000);
});

test("rentang tersemat memakai panjang jendela untuk bucket", async () => {
  const to = NOW - DAY;
  const h = setup({
    ...base,
    pinned: { from: new Date(to - 3 * DAY).toISOString(), to: new Date(to).toISOString() },
  });
  await h.ui.flush();
  assert.equal(h.urls[0].searchParams.get("bucket"), "5s");
});

test("tick digabung ke buffer hanya saat bucket 500 ms", async () => {
  const h = setup(base);
  await h.ui.flush();
  const measuredAt = new Date(NOW - 1000).toISOString();
  h.set({ streamTick: tickAt(measuredAt, 5) });
  await h.ui.flush();
  assert.equal(h.ui.current.buffer.ts.length, 1);
  assert.equal(h.ui.current.buffer.temp[0], 30);

  const coarse = setup({ ...base, rangeMs: 7 * DAY });
  await coarse.ui.flush();
  coarse.set({ streamTick: tickAt(measuredAt, 5) });
  await coarse.ui.flush();
  assert.equal(coarse.ui.current.buffer.ts.length, 0);
});

test("fetch inkremental tumpang tindih max(5 dtk, langkah) dan sejajar bucket", async () => {
  const fine = setup(base);
  await fine.ui.flush();
  await fine.runIncremental();
  const fineFrom = Date.parse(fine.urls.at(-1)!.searchParams.get("from")!);
  const loadedTo = Date.parse(fine.urls[0].searchParams.get("to")!);
  assert.equal(fineFrom, Math.floor((loadedTo - 5000) / 500) * 500);

  const coarse = setup({ ...base, rangeMs: 30 * DAY });
  await coarse.ui.flush();
  await coarse.runIncremental();
  const coarseFrom = Date.parse(coarse.urls.at(-1)!.searchParams.get("from")!);
  const coarseTo = Date.parse(coarse.urls[0].searchParams.get("to")!);
  assert.equal(coarseFrom, Math.floor((coarseTo - 30_000) / 30_000) * 30_000);
  assert.equal(coarse.urls.at(-1)!.searchParams.get("bucket"), "30s");
});

test("deviceId ikut dikirim ke request series", async () => {
  const h = setup({ ...base, deviceId: "dev-a" });
  await h.ui.flush();
  assert.equal(h.urls[0].searchParams.get("deviceId"), "dev-a");
  await h.runIncremental();
  assert.equal(h.urls.at(-1)!.searchParams.get("deviceId"), "dev-a");

  const none = setup(base);
  await none.ui.flush();
  assert.equal(none.urls[0].searchParams.has("deviceId"), false);
});

test("ganti deviceId memuat ulang dan mengosongkan buffer", async () => {
  const h = setup({ ...base, deviceId: "dev-a" });
  await h.ui.flush();
  h.set({ streamTick: tickAt(new Date(NOW - 1000).toISOString(), 5, "dev-a") });
  await h.ui.flush();
  assert.equal(h.ui.current.buffer.ts.length, 1);
  const before = h.urls.length;

  h.set({ deviceId: "dev-b", streamTick: null });
  await h.ui.flush();
  assert.equal(h.urls.length, before + 1);
  assert.equal(h.urls.at(-1)!.searchParams.get("deviceId"), "dev-b");
  assert.equal(h.ui.current.buffer.ts.length, 0);
});

test("tick dari perangkat lain diabaikan", async () => {
  const h = setup({ ...base, deviceId: "dev-a" });
  await h.ui.flush();
  h.set({ streamTick: tickAt(new Date(NOW - 1000).toISOString(), 5, "dev-b") });
  await h.ui.flush();
  assert.equal(h.ui.current.buffer.ts.length, 0);
});
