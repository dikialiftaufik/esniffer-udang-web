/**
 * Model kartu sensor: urutan, keadaan data, baris perubahan, dan label rentang.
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
  latestQualities,
  summaryState,
  type SummaryState,
} from "../../../../../src/features/chambers/client/sensor-cards.ts";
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

/** Ringkasan rentang termuat, kecuali ditentukan lain. */
function buildCardViews(
  input: Omit<Parameters<typeof buildViews>[0], "rangeState"> & { rangeState?: SummaryState },
) {
  return buildViews({ rangeState: "ready", ...input });
}

const ok = { mq137: "OK", mq136: "OK", mq4: "OK", temp: "OK", hum: "OK" } as const;
test("urutan kartu: MQ-136, MQ-4, MQ-137, Kelembapan, Suhu", () => {
  assert.deepEqual([...CARD_ORDER], ["mq137", "mq136", "mq4", "temp", "hum"]);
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

test("data normal: tidak ada badge kesegaran, gauge, ataupun rentang status di kartu mana pun", () => {
  const views = buildCardViews({ summary: summary(), quality: ok });
  for (const key of CARD_ORDER) {
    assert.equal(views[key].badge, "none", key);
    assert.equal("gaugePercent" in views[key], false, key);
  }
  assert.equal(views.mq137.value, 700, "angka tetap tampil");
});

test("ringkasan termuat tetapi kosong: nilai null di semua kartu, tanpa status", () => {
  for (const s of [summary({ mq137: empty, mq136: empty, mq4: empty, temp: empty, hum: empty })]) {
    const views = buildCardViews({
      summary: s,
      quality: ok,
      });
    for (const key of CARD_ORDER) {
      assert.equal(views[key].value, null, key);
      assert.equal(views[key].change, null, key);
      assert.equal(views[key].badge, "noData", key);
    }
  }
});

test("kualitas bukan OK mengalahkan badge lain dan meredupkan angka valid terakhir", () => {
  const views = buildCardViews({
    summary: summary(),
    quality: { ...ok, mq137: "SENSOR_ERROR", hum: "OUT_OF_RANGE" },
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

test("badge: setiap keadaan data punya ikon dan teks, bukan hanya warna", () => {
  const all = ["sensorError", "noData", "loading", "unavailable"] as const;
  const keys = new Set<string>();
  for (const badge of all) {
    const view = badgeView(badge);
    assert.ok(view.icon, badge);
    assert.ok(translate("id", view.labelKey).length > 0, badge);
    keys.add(view.labelKey);
  }
  assert.equal(keys.size, all.length, "teks tiap badge berbeda");
  assert.equal(badgeView("sensorError").tone, "error");
  assert.equal(badgeView("noData").tone, "neutral");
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

test("sedang dimuat atau menunggu bukan 'Tidak ada data': badge memuat dan angka null", () => {
  for (const rangeState of ["loading", "idle"] as const) {
    // Walau ada ringkasan lama (mis. rentang sebelumnya), kartu tidak menampilkannya.
    for (const s of [null, summary()]) {
      const views = buildCardViews({
        summary: s,
        rangeState,
            quality: ok,
          });
      for (const key of CARD_ORDER) {
        assert.equal(views[key].badge, "loading", `${rangeState} ${key}`);
        assert.equal(views[key].value, null, key);
        assert.equal(views[key].change, null, key);
          assert.equal(views[key].isLastValid, false, key);
      }
    }
  }
});

test("pengambilan gagal tanpa data: badge tidak tersedia, bukan 'Tidak ada data'", () => {
  const views = buildCardViews({
    summary: null,
    rangeState: "failed",
    quality: ok,
  });
  for (const key of CARD_ORDER) {
    assert.equal(views[key].badge, "unavailable", key);
    assert.equal(views[key].value, null, key);
  }
});

test("hasil termuat dan kosong tetap 'Tidak ada data'", () => {
  const views = buildCardViews({
    summary: summary({ mq137: empty, mq136: empty, mq4: empty, temp: empty, hum: empty }),
    quality: ok,
  });
  assert.equal(views.mq136.badge, "noData");
  assert.equal(views.mq137.badge, "noData");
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
