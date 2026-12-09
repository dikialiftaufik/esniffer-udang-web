/**
 * Data lima kartu: dua ringkasan (rentang dan 30 dtk status). Yang diuji:
 * memuat bukan "tidak ada data", dan status tidak pernah basi.
 */

import assert from "node:assert/strict";
import test from "node:test";
import { createReactHarness } from "../../../../helpers/react-harness.ts";
import * as rangeSummary from "../../../../../src/features/chambers/client/range-summary.ts";
import * as sensorCards from "../../../../../src/features/chambers/client/sensor-cards.ts";
import type { TimeWindow } from "../../../../../src/features/chambers/client/ranges.ts";
import type { SensorCardView } from "../../../../../src/features/chambers/client/sensor-cards.ts";
import type { SeriesKey } from "../../../../../src/features/chambers/client/series.ts";
import type { ChamberContext } from "../../../../../src/shared/telemetry/context.ts";
import type {
  MetricSummary,
  RangeSummary,
} from "../../../../../src/shared/telemetry/summary.ts";

const MIN = 60_000;
const NOW = Date.parse("2026-12-09T03:00:00.000Z");
const live = (rangeMs: number): TimeWindow => ({
  fromMs: NOW - rangeMs,
  toMs: NOW,
  anchor: "now",
});

const point = (value: number) => ({ value, at: new Date(NOW).toISOString() });
const metric = (first: number, last: number): MetricSummary => ({
  count: 5,
  first: point(first),
  last: point(last),
  min: point(Math.min(first, last)),
  max: point(Math.max(first, last)),
  avg: (first + last) / 2,
});
const summaryOf = (median: number | null, last = 700): RangeSummary => ({
  from: new Date(NOW - 15 * MIN).toISOString(),
  to: new Date(NOW).toISOString(),
  rows: 5,
  metrics: {
    mq137: metric(650, last),
    mq136: metric(1000, 1010),
    mq4: metric(2000, 1990),
    temp: metric(30, 30.4),
    hum: metric(60, 60),
  },
  mq137Median30s: median,
});

const ok = { mq137: "OK", mq136: "OK", mq4: "OK", temp: "OK", hum: "OK" } as const;
const session: ChamberContext = {
  batch: null,
  groups: [],
  activeSession: {
    sessionId: "s",
    storageCondition: "ROOM_TEMP",
    startedAtUtc: new Date(NOW).toISOString(),
    endsAtUtc: new Date(NOW + 15 * MIN).toISOString(),
  },
};

interface Args {
  chamberId: string;
  deviceId: string | null;
  timeWindow: TimeWindow;
  streamTick: null;
  context: ChamberContext | null;
  quality: Record<SeriesKey, string | null>;
  latestFailed?: boolean;
  retryLatest?: () => void;
}
interface Result {
  views: Record<SeriesKey, SensorCardView>;
  mq137Median30s: number | null;
  failed: boolean;
  retry: () => void;
}
interface Call {
  url: string;
  /** Jendela 30 dtk = ringkasan status; selain itu ringkasan rentang. */
  isStatus: boolean;
  respond: (body: RangeSummary) => void;
  fail: (status: number) => void;
}

function setup(initial: Partial<Args> = {}) {
  const harness = createReactHarness();
  const calls: Call[] = [];
  const apiFetch = (url: string) =>
    new Promise<Response>((resolve) => {
      const q = new URL(url, "http://x").searchParams;
      calls.push({
        url,
        isStatus: Date.parse(q.get("to")!) - Date.parse(q.get("from")!) === 30_000,
        respond: (data) => resolve(Response.json({ data })),
        fail: (status) => resolve(Response.json({ error: {} }, { status })),
      });
    });
  const timers = new Map<number, () => void>();
  let timerId = 0;
  const globals = {
    setTimeout: (fn: () => void) => {
      timers.set(++timerId, fn);
      return timerId;
    },
    clearTimeout: (id: number) => void timers.delete(id),
  };
  const polled = harness.load(
    "src/features/chambers/hooks/usePolledData.ts",
    { "../../auth/client/AuthProvider": { useAuth: () => ({ apiFetch }) } },
    globals,
  );
  const rangeHook = harness.load(
    "src/features/chambers/hooks/useRangeSummary.ts",
    { "./usePolledData": polled, "../client/range-summary": rangeSummary },
  );
  const { useSensorCards } = harness.load<{
    useSensorCards: (args: Args) => Result;
  }>("src/features/chambers/hooks/useSensorCards.ts", {
    "../client/sensor-cards": sensorCards,
    "./useRangeSummary": rangeHook,
  });
  let args: Args = {
    chamberId: "CH-01",
    deviceId: "d",
    timeWindow: live(15 * MIN),
    streamTick: null,
    context: session,
    quality: { ...ok },
    ...initial,
  };
  const ui = harness.mount(() => useSensorCards(args));
  const latest = (isStatus: boolean) => calls.filter((c) => c.isStatus === isStatus).at(-1)!;
  return {
    ui,
    calls,
    latest,
    set(patch: Partial<Args>) {
      args = { ...args, ...patch };
      ui.render();
    },
    /** Menjalankan semua timer terjadwal (poll berikutnya). */
    async fireAll() {
      const pending = [...timers.values()];
      timers.clear();
      for (const fn of pending) fn();
      await ui.flush();
    },
  };
}

const views = (h: ReturnType<typeof setup>) => h.ui.current.views;

test("sebelum ringkasan pertama datang kartu 'memuat', bukan 'tidak ada data'", () => {
  const h = setup();
  for (const view of Object.values(views(h))) {
    assert.equal(view.badge, "loading");
    assert.equal(view.value, null);
  }
});

test("ringkasan rentang termuat tetapi status masih dimuat: angka MQ-137 tampil, status belum", async () => {
  const h = setup();
  h.latest(false).respond(summaryOf(480));
  await h.ui.flush();
  assert.equal(views(h).mq137.value, 700);
  assert.equal(views(h).mq137.badge, "loading");
  assert.equal(views(h).mq136.badge, "support");
});

test("status dari median yang berhasil diambil", async () => {
  const h = setup();
  h.latest(false).respond(summaryOf(null));
  h.latest(true).respond(summaryOf(480));
  await h.ui.flush();
  assert.equal(h.ui.current.mq137Median30s, 480);
  assert.equal(views(h).mq137.badge, "fresh");
});

test("jendela bergeser melewati akhir sesi saat /context basi: status hilang", async () => {
  const h = setup();
  h.latest(false).respond(summaryOf(null));
  h.latest(true).respond(summaryOf(480));
  await h.ui.flush();
  assert.equal(views(h).mq137.badge, "fresh");
  // Konteks yang sama (gagal diperbarui), jendela live sudah lewat akhir sesi.
  h.set({ timeWindow: { ...live(15 * MIN), toMs: NOW + 16 * MIN } });
  h.latest(false).respond(summaryOf(null));
  h.latest(true).respond(summaryOf(480));
  await h.ui.flush();
  assert.equal(h.ui.current.mq137Median30s, 480, "median tetap ada; hanya sesinya yang berakhir");
  assert.equal(views(h).mq137.badge, "noSample");
});

test("poll status gagal: median jadi null dan badge status hilang; poll berikutnya memulihkan", async () => {
  const h = setup();
  h.latest(false).respond(summaryOf(null));
  h.latest(true).respond(summaryOf(480));
  await h.ui.flush();
  assert.equal(views(h).mq137.badge, "fresh");

  await h.fireAll();
  h.latest(true).fail(500);
  h.latest(false).respond(summaryOf(null));
  await h.ui.flush();
  assert.equal(h.ui.current.mq137Median30s, null);
  assert.equal(views(h).mq137.badge, "unavailable");
  assert.equal(views(h).mq137.gaugePercent, null);
  assert.equal(views(h).mq137.value, 700, "angka rentang tetap tampil");

  await h.fireAll();
  h.latest(true).respond(summaryOf(560));
  h.latest(false).respond(summaryOf(null));
  await h.ui.flush();
  assert.equal(h.ui.current.mq137Median30s, 560);
  assert.equal(views(h).mq137.badge, "edible");
});

test("ganti rentang: kartu memuat lagi, nilai rentang lama tidak tampil", async () => {
  const h = setup();
  h.latest(false).respond(summaryOf(null));
  h.latest(true).respond(summaryOf(480));
  await h.ui.flush();
  assert.equal(views(h).mq137.badge, "fresh");

  h.set({ timeWindow: live(60 * MIN) });
  for (const view of Object.values(views(h))) {
    assert.equal(view.badge, "loading");
    assert.equal(view.value, null);
  }
});

test("pindah ke jendela riwayat: median jendela sebelumnya tidak dipakai sebagai status", async () => {
  const h = setup();
  h.latest(false).respond(summaryOf(null));
  h.latest(true).respond(summaryOf(480));
  await h.ui.flush();
  assert.equal(views(h).mq137.badge, "fresh");

  const pinned: TimeWindow = { fromMs: NOW - 2 * 60 * MIN, toMs: NOW - 60 * MIN, anchor: "pinned" };
  h.set({ timeWindow: pinned });
  assert.equal(h.ui.current.mq137Median30s, null);
  assert.equal(views(h).mq137.badge, "loading");
  // Ringkasan rentang riwayat datang lebih dulu; status jendela itu belum.
  h.latest(false).respond(summaryOf(null, 650));
  await h.ui.flush();
  assert.equal(views(h).mq137.value, 650);
  assert.equal(views(h).mq137.badge, "loading");
});

test("rentang gagal tanpa data: badge tidak tersedia dan failed=true", async () => {
  const h = setup();
  h.latest(false).fail(500);
  h.latest(true).fail(500);
  await h.ui.flush();
  assert.equal(h.ui.current.failed, true);
  for (const view of Object.values(views(h))) assert.equal(view.badge, "unavailable");
});

test("/latest belum ada: memuat; /latest gagal: tidak tersedia dengan coba lagi, tanpa permintaan ringkasan", () => {
  const waiting = setup({ chamberId: "" });
  assert.equal(waiting.calls.length, 0);
  assert.equal(waiting.ui.current.failed, false);
  assert.equal(views(waiting).mq136.badge, "loading");

  let retried = 0;
  const failed = setup({ chamberId: "", latestFailed: true, retryLatest: () => retried++ });
  assert.equal(failed.calls.length, 0);
  assert.equal(failed.ui.current.failed, true);
  assert.equal(views(failed).mq136.badge, "unavailable");
  failed.ui.current.retry();
  assert.equal(retried, 1);
});
