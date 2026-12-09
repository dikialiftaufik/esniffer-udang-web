/**
 * Model kartu sensor: urutan, badge, gauge, baris perubahan, tabel referensi,
 * dan label rentang.
 */

import assert from "node:assert/strict";
import test from "node:test";
import { translate } from "../../../../../src/client/i18n/translate.ts";
import { rangeLabel } from "../../../../../src/features/chambers/client/range-label.ts";
import { RANGE_KEYS } from "../../../../../src/features/chambers/client/ranges.ts";
import {
  CARD_ORDER,
  SENSOR_CARDS,
  badgeView,
  buildCardViews as buildViews,
  changeView,
  gaugeZones,
  latestQualities,
  popoverAlign,
  referenceSections,
  statusWindow,
  summaryState,
  type SummaryState,
} from "../../../../../src/features/chambers/client/sensor-cards.ts";
import type { ChamberContext } from "../../../../../src/shared/telemetry/context.ts";
import type {
  MetricSummary,
  RangeSummary,
} from "../../../../../src/shared/telemetry/summary.ts";

const at = "2026-12-09T03:00:00.000Z";
const point = (value: number) => ({ value, at });
const metric = (first: number, last: number): MetricSummary => ({
  count: 5,
  first: point(first),
  last: point(last),
  min: point(Math.min(first, last)),
  max: point(Math.max(first, last)),
  avg: (first + last) / 2,
});
const empty: MetricSummary = { count: 0, first: null, last: null, min: null, max: null, avg: null };

const summary = (overrides: Partial<RangeSummary["metrics"]> = {}): RangeSummary => ({
  from: at,
  to: at,
  rows: 5,
  metrics: {
    mq137: metric(650, 700),
    mq136: metric(1000, 1010),
    mq4: metric(2000, 1990),
    temp: metric(30, 30.4),
    hum: metric(60, 60),
    ...overrides,
  },
  mq137Median30s: 480,
});

/** Ringkasan rentang dan status sama-sama termuat, kecuali ditentukan lain. */
function buildCardViews(
  input: Omit<Parameters<typeof buildViews>[0], "rangeState" | "statusState" | "windowEndMs"> & {
    rangeState?: SummaryState;
    statusState?: SummaryState;
    windowEndMs?: number;
  },
) {
  return buildViews({ rangeState: "ready", statusState: "ready", windowEndMs: Date.parse(at), ...input });
}

const ok = { mq137: "OK", mq136: "OK", mq4: "OK", temp: "OK", hum: "OK" } as const;
const session: ChamberContext = {
  batch: null,
  groups: [],
  activeSession: {
    sessionId: "s",
    storageCondition: "COLD",
    startedAtUtc: at,
    endsAtUtc: "2026-12-09T04:00:00.000Z",
  },
};

test("urutan kartu: MQ-136, MQ-4, MQ-137, Kelembapan, Suhu", () => {
  assert.deepEqual([...CARD_ORDER], ["mq136", "mq4", "mq137", "hum", "temp"]);
  assert.equal(SENSOR_CARDS.mq136.image, "/mq136.png");
  assert.equal(SENSOR_CARDS.hum.image, "/dht22.png");
  assert.equal(SENSOR_CARDS.temp.image, "/dht22.png");
});

test("desimal gas 0 dan DHT 1, dengan satuan masing-masing", () => {
  for (const key of ["mq136", "mq4", "mq137"] as const) {
    assert.equal(SENSOR_CARDS[key].decimals, 0);
    assert.equal(SENSOR_CARDS[key].unit, "ADC");
  }
  assert.deepEqual(
    [SENSOR_CARDS.hum.decimals, SENSOR_CARDS.hum.unit, SENSOR_CARDS.temp.decimals, SENSOR_CARDS.temp.unit],
    [1, "% RH", 1, "°C"],
  );
});

test("hanya MQ-137 yang punya status; empat kartu lain 'Pendukung'", () => {
  const views = buildCardViews({
    summary: summary(),
    mq137Median30s: 480,
    quality: ok,
    context: session,
  });
  assert.equal(views.mq137.badge, "fresh");
  for (const key of ["mq136", "mq4", "hum", "temp"] as const) {
    assert.equal(views[key].badge, "support", key);
    assert.equal(views[key].gaugePercent, null, key);
  }
});

test("MQ-137 tanpa sesi aktif: Tanpa sampel dan tanpa gauge", () => {
  const views = buildCardViews({
    summary: summary(),
    mq137Median30s: 480,
    quality: ok,
    context: { ...session, activeSession: null },
  });
  assert.equal(views.mq137.badge, "noSample");
  assert.equal(views.mq137.gaugePercent, null);
});

test("status MQ-137 dari median 30 dtk, bukan nilai terakhir rentang", () => {
  // Nilai terakhir 700 (busuk) tetapi median 30 dtk 550 (dapat dikonsumsi).
  const views = buildCardViews({
    summary: summary(),
    mq137Median30s: 550,
    quality: ok,
    context: session,
  });
  assert.equal(views.mq137.value, 700);
  assert.equal(views.mq137.badge, "edible");
});

test("ringkasan termuat tetapi kosong: nilai null di semua kartu, tanpa status", () => {
  for (const s of [summary({ mq137: empty, mq136: empty, mq4: empty, temp: empty, hum: empty })]) {
    const views = buildCardViews({
      summary: s,
      mq137Median30s: null,
      quality: ok,
      context: session,
    });
    for (const key of CARD_ORDER) {
      assert.equal(views[key].value, null, key);
      assert.equal(views[key].change, null, key);
      assert.equal(views[key].badge, "noData", key);
      assert.equal(views[key].gaugePercent, null, key);
    }
  }
});

test("kualitas bukan OK mengalahkan badge lain dan meredupkan angka valid terakhir", () => {
  const views = buildCardViews({
    summary: summary(),
    mq137Median30s: 480,
    quality: { ...ok, mq137: "SENSOR_ERROR", hum: "OUT_OF_RANGE" },
    context: session,
  });
  assert.equal(views.mq137.badge, "sensorError");
  assert.equal(views.mq137.isLastValid, true);
  assert.equal(views.mq137.value, 700, "angka valid terakhir tetap tampil");
  assert.equal(views.mq137.lastValidAt, at);
  assert.equal(views.hum.badge, "sensorError");
  assert.equal(views.mq4.isLastValid, false);
});

test("kualitas pembacaan terbaru: jendela riwayat tidak memakainya", () => {
  const values = {
    mq137Raw: { quality: "SENSOR_ERROR" },
    mq136Raw: { quality: "OK" },
    temperatureC: { quality: "OK" },
  };
  const live = latestQualities(values, "now");
  assert.equal(live.mq137, "SENSOR_ERROR");
  assert.equal(live.mq136, "OK");
  assert.equal(live.mq4, null, "belum ada pembacaan = null, bukan error");
  assert.equal(latestQualities(values, "last-data").mq137, "SENSOR_ERROR");
  for (const q of Object.values(latestQualities(values, "pinned"))) assert.equal(q, null);
  assert.equal(latestQualities(null, "now").temp, null);
});

test("badge: setiap status punya ikon dan teks, bukan hanya warna", () => {
  const all = ["fresh", "edible", "spoiled", "noSample", "support", "sensorError", "noData"] as const;
  const keys = new Set<string>();
  for (const badge of all) {
    const view = badgeView(badge);
    assert.ok(view.icon, badge);
    assert.ok(translate("id", view.labelKey).length > 0, badge);
    keys.add(view.labelKey);
  }
  assert.equal(keys.size, all.length, "teks tiap badge berbeda");
  assert.equal(badgeView("fresh").tone, "fresh");
  assert.equal(badgeView("spoiled").tone, "spoiled");
  assert.equal(badgeView("support").tone, "neutral");
  assert.equal(translate("id", badgeView("support").labelKey), "Pendukung");
});

test("gauge: zona dari ambang MQ-137 berjumlah 100 persen", () => {
  const z = gaugeZones();
  assert.equal(z.fresh, 50);
  assert.ok(Math.abs(z.edible - 10) < 1e-9);
  assert.ok(Math.abs(z.spoiled - 40) < 1e-9);
  assert.ok(Math.abs(z.fresh + z.edible + z.spoiled - 100) < 1e-9);
});

test("gauge: posisi penanda dijepit ke 2–98 persen", () => {
  const at = (median: number) =>
    buildCardViews({
      summary: summary(),
      mq137Median30s: median,
      quality: ok,
      context: session,
    }).mq137.gaugePercent;
  assert.equal(at(0), 2);
  assert.equal(at(5000), 98);
  assert.equal(at(500), 50);
  assert.equal(at(Number.NaN), null);
});

test("perubahan: arah, tanda, dan nol hasil pembulatan dianggap datar", () => {
  assert.deepEqual(changeView(7, 0), { direction: "up", sign: "+", magnitude: 7 });
  assert.deepEqual(changeView(-0.24, 1), { direction: "down", sign: "−", magnitude: 0.24 });
  assert.deepEqual(changeView(0, 0), { direction: "flat", sign: "", magnitude: 0 });
  assert.deepEqual(changeView(0.04, 1), { direction: "flat", sign: "", magnitude: 0 });
  assert.deepEqual(changeView(-0.4, 0), { direction: "flat", sign: "", magnitude: 0 });
  assert.equal(changeView(null, 1), null);
  assert.equal(changeView(Number.NaN, 1), null);
});

test("label rentang pendek mengikuti panjang rentang dan bahasa", () => {
  const id = (key: string) => rangeLabel(key as never, (k, p) => translate("id", k, p));
  const en = (key: string) => rangeLabel(key as never, (k, p) => translate("en", k, p));
  assert.equal(id("15m"), "15 mnt");
  assert.equal(id("1m"), "1 mnt");
  assert.equal(id("1h"), "1 jam");
  assert.equal(id("16h"), "16 jam");
  assert.equal(id("1d"), "1 hari");
  assert.equal(id("3d"), "3 hari");
  assert.equal(id("1w"), "1 minggu");
  assert.equal(id("4w"), "4 minggu");
  assert.equal(id("1mo"), "1 bulan");
  assert.equal(id("6mo"), "6 bulan");
  assert.equal(id("1y"), "1 tahun");
  assert.equal(en("15m"), "15 min");
  assert.equal(en("1d"), "1 day");
  assert.equal(en("3d"), "3 days");
  assert.equal(en("1w"), "1 week");
  assert.equal(en("3mo"), "3 months");
  const labels = new Set(RANGE_KEYS.map((key) => id(key)));
  assert.equal(labels.size, RANGE_KEYS.length, "tiap rentang punya label berbeda");
});

test("referensi dengan sesi aktif: tiga baris untuk kondisi simpan sesi itu", () => {
  const [section, ...rest] = referenceSections("temp", "COLD");
  assert.equal(rest.length, 0);
  assert.equal(section.storage, "COLD");
  assert.deepEqual(
    section.rows.map((r) => r.status),
    ["fresh", "edible", "spoiled"],
  );
  assert.deepEqual([section.rows[0].min, section.rows[0].max], [29.7, 32.9]);
  assert.deepEqual([section.rows[1].min, section.rows[1].max], [29.9, 33.3]);
  const room = referenceSections("temp", "ROOM_TEMP")[0];
  assert.deepEqual([room.rows[0].min, room.rows[0].max], [31.8, 34.5]);
});

test("referensi tanpa sesi: dua tabel, suhu ruang lalu suhu dingin", () => {
  const sections = referenceSections("mq136", null);
  assert.deepEqual(
    sections.map((s) => s.storage),
    ["ROOM_TEMP", "COLD"],
  );
  assert.equal(sections[0].rows[0].min, 972);
  assert.equal(sections[1].rows[0].min, 967);
});

test("rentang yang belum ada datanya (busuk suhu dingin) bernilai null", () => {
  const cold = referenceSections("mq4", "COLD")[0];
  assert.equal(cold.rows[2].status, "spoiled");
  assert.deepEqual([cold.rows[2].min, cold.rows[2].max], [null, null]);
});

test("MQ-137 tanpa sesi: ambang sama di kedua kondisi, cukup satu tabel tanpa judul kondisi", () => {
  const sections = referenceSections("mq137", null);
  assert.equal(sections.length, 1);
  assert.equal(sections[0].storage, null);
  assert.deepEqual(
    sections[0].rows.map((r) => [r.min, r.max]),
    [[0, 500], [501, 600], [601, 4095]],
  );
});

test("jendela status: 30 detik terakhir dengan jangkar yang sama", () => {
  const w = statusWindow({ fromMs: 0, toMs: 1_000_000, anchor: "last-data" });
  assert.deepEqual(w, { fromMs: 970_000, toMs: 1_000_000, anchor: "last-data" });
});

test("popover menempel ke sisi yang muat di layar", () => {
  assert.equal(popoverAlign({ left: 16, right: 180 }, 375, 300), "left");
  assert.equal(popoverAlign({ left: 190, right: 359 }, 375, 300), "right");
  assert.equal(popoverAlign({ left: 20, right: 270 }, 1440, 300), "left");
  assert.equal(popoverAlign({ left: 1200, right: 1360 }, 1440, 300), "right");
});

test("sedang dimuat atau menunggu bukan 'Tidak ada data': badge memuat dan angka null", () => {
  for (const rangeState of ["loading", "idle"] as const) {
    // Walau ada ringkasan lama (mis. rentang sebelumnya), kartu tidak menampilkannya.
    for (const s of [null, summary()]) {
      const views = buildCardViews({
        summary: s,
        rangeState,
        mq137Median30s: 480,
        quality: ok,
        context: session,
      });
      for (const key of CARD_ORDER) {
        assert.equal(views[key].badge, "loading", `${rangeState} ${key}`);
        assert.equal(views[key].value, null, key);
        assert.equal(views[key].change, null, key);
        assert.equal(views[key].gaugePercent, null, key);
        assert.equal(views[key].isLastValid, false, key);
      }
    }
  }
});

test("pengambilan gagal tanpa data: badge tidak tersedia, bukan 'Tidak ada data'", () => {
  const views = buildCardViews({
    summary: null,
    rangeState: "failed",
    mq137Median30s: null,
    quality: ok,
    context: session,
  });
  for (const key of CARD_ORDER) {
    assert.equal(views[key].badge, "unavailable", key);
    assert.equal(views[key].value, null, key);
  }
});

test("hasil termuat dan kosong tetap 'Tidak ada data'", () => {
  const views = buildCardViews({
    summary: summary({ mq137: empty, mq136: empty, mq4: empty, temp: empty, hum: empty }),
    mq137Median30s: null,
    quality: ok,
    context: session,
  });
  assert.equal(views.mq136.badge, "noData");
  assert.equal(views.mq137.badge, "noData");
});

test("ringkasan rentang termuat, status 30 dtk masih dimuat: angka tampil, status tidak", () => {
  const views = buildCardViews({
    summary: summary(),
    statusState: "loading",
    mq137Median30s: 480,
    quality: ok,
    context: session,
  });
  assert.equal(views.mq137.value, 700);
  assert.equal(views.mq137.badge, "loading");
  assert.equal(views.mq137.gaugePercent, null);
  assert.equal(views.mq136.badge, "support", "kartu lain tidak menunggu status");
});

test("median tidak dipakai bila status gagal: tidak tersedia, tanpa gauge", () => {
  const views = buildCardViews({
    summary: summary(),
    statusState: "failed",
    mq137Median30s: 480,
    quality: ok,
    context: session,
  });
  assert.equal(views.mq137.badge, "unavailable");
  assert.equal(views.mq137.gaugePercent, null);
});

test("sesi di konteks sudah berakhir sebelum akhir jendela: tanpa status", () => {
  const views = buildCardViews({
    summary: summary(),
    mq137Median30s: 480,
    quality: ok,
    context: session,
    windowEndMs: Date.parse("2026-12-09T04:00:01.000Z"),
  });
  assert.equal(views.mq137.badge, "noSample");
  assert.equal(views.mq137.gaugePercent, null);
});

test("status yang tertunda tidak mengubah 'Tanpa sampel' dan 'Sensor error'", () => {
  const noSession = buildCardViews({
    summary: summary(),
    statusState: "loading",
    mq137Median30s: null,
    quality: ok,
    context: { ...session, activeSession: null },
  });
  assert.equal(noSession.mq137.badge, "noSample");
  const error = buildCardViews({
    summary: summary(),
    statusState: "failed",
    mq137Median30s: null,
    quality: { ...ok, mq137: "SENSOR_ERROR" },
    context: session,
  });
  assert.equal(error.mq137.badge, "sensorError");
});

test("keadaan ringkasan: data menang atas galat, kecuali galat diutamakan", () => {
  const base = { hasData: false, isLoading: false, error: null as string | null };
  assert.equal(summaryState(base), "idle");
  assert.equal(summaryState({ ...base, isLoading: true }), "loading");
  assert.equal(summaryState({ ...base, error: "x" }), "failed");
  assert.equal(summaryState({ ...base, hasData: true, error: "x" }), "ready");
  assert.equal(summaryState({ ...base, hasData: true, error: "x" }, true), "failed");
  assert.equal(summaryState({ ...base, hasData: true }, true), "ready");
});
