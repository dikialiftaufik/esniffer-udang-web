/**
 * Sumbu dan teks grafik satu sensor: domain Y yang selalu memuat min/maks
 * ringkasan (label tidak terpotong), tick X, judul X, dan banner panel.
 */

import assert from "node:assert/strict";
import test from "node:test";
import { translate } from "../../../../../src/client/i18n/translate.ts";
import {
  pointCount,
  seriesExtent,
  xTicks,
  xTitle,
  yAxis,
  yTitleKey,
} from "../../../../../src/features/chambers/client/chart-view.ts";
import { dhtBanner, panelBanners } from "../../../../../src/features/chambers/client/panel-banners.ts";
import type { ChartRow, SeriesBuffer } from "../../../../../src/features/chambers/client/series.ts";

const MIN = 60_000;
const NOW = Date.UTC(2026, 11, 8, 6, 41, 7);

test("domain Y memuat min/maks data dan ringkasan, dengan ruang label di atas dan bawah", () => {
  const axis = yAxis([2295, 2370, 2291, 2373]);
  assert.ok(axis);
  const [lo, hi] = axis.domain;
  assert.ok(lo < 2291 && hi > 2373, `${lo}..${hi}`);
  // Label maks/min butuh ruang: titik ekstrem tidak menempel di tepi.
  assert.ok((2373 - lo) / (hi - lo) <= 0.9);
  assert.ok((2291 - lo) / (hi - lo) >= 0.1);
  assert.equal(axis.ticks[0], lo);
  assert.equal(axis.ticks.at(-1), hi);
  assert.ok(axis.ticks.length >= 3 && axis.ticks.length <= 7);
  assert.equal(axis.decimals, 0);
});

test("domain Y: nilai ringkasan di luar data grafik (rata-rata bucket) tetap masuk", () => {
  const axis = yAxis([30.1, 30.4, 29.2]);
  assert.ok(axis);
  assert.ok(axis.domain[0] <= 29.2 && axis.domain[1] >= 30.4);
  assert.ok(axis.decimals >= 1);
});

test("domain Y: satu nilai tetap punya rentang; nilai positif tidak turun di bawah nol; kosong → null", () => {
  const flat = yAxis([500, 500]);
  assert.ok(flat && flat.domain[0] < 500 && flat.domain[1] > 500);
  const low = yAxis([0, 3]);
  assert.ok(low && low.domain[0] >= 0);
  assert.equal(yAxis([]), null);
  assert.equal(yAxis([Number.NaN]), null);
});

const row = (ts: number, mq4: number | null): ChartRow => ({
  ts,
  mq137: null,
  mq136: 1,
  mq4,
  temp: null,
  hum: null,
});

test("ekstrem seri hanya dari nilai sensor terpilih", () => {
  assert.deepEqual(seriesExtent([row(1, 5), row(2, null), row(3, 2)], "mq4"), [2, 5]);
  assert.deepEqual(seriesExtent([row(1, null)], "mq4"), []);
});

test("jumlah titik: nilai nyata sensor di dalam jendela", () => {
  const buffer: SeriesBuffer = {
    ts: [0, 500, 1000, 1500],
    mq137: [1, 2, null, 4],
    mq136: [null, null, null, null],
    mq4: [1, 1, 1, 1],
    temp: [1, 1, 1, 1],
    hum: [1, 1, 1, 1],
  };
  assert.equal(pointCount(buffer, "mq137", 0, 1500), 3);
  assert.equal(pointCount(buffer, "mq137", 600, 1500), 1);
  assert.equal(pointCount(buffer, "mq136", 0, 1500), 0);
});

test("tick X 15 menit: jam:menit, tanggal hanya di tick pertama", () => {
  const ticks = xTicks(NOW - 15 * MIN, NOW, "id");
  assert.equal(ticks[0].time, "13:28:00");
  assert.equal(ticks[0].date, "8 Des");
  assert.ok(ticks.slice(1).every((tick) => tick.date === null));
});

test("tick X lintas hari menandai tanggal baru; tick harian menampilkan tanggal saja", () => {
  const day = xTicks(NOW - 24 * 60 * MIN, NOW, "en");
  const dated = day.filter((tick) => tick.date !== null).map((tick) => tick.date);
  assert.deepEqual(dated, ["7 Dec", "8 Dec"]);
  const week = xTicks(NOW - 7 * 24 * 60 * MIN, NOW, "id");
  assert.ok(week.every((tick) => tick.date === null && /^\d+ Des$/.test(tick.time)));
});

test("judul X: interval nyata untuk bucket 0,5 dtk; rata-rata per bucket untuk bucket besar", () => {
  const live = xTitle({ stepMs: 500, intervalMs: 1000, count: 1801, locale: "id" });
  assert.equal(
    translate("id", live.key, live.params),
    "Waktu (WIB, UTC+7) · tiap titik ≈ 1,0 dtk · 1.801 titik",
  );
  const week = xTitle({ stepMs: 5000, intervalMs: 5000, count: 120_000, locale: "id" });
  assert.equal(
    translate("id", week.key, week.params),
    "Waktu (WIB, UTC+7) · rata-rata per 5,0 dtk · 120.000 titik",
  );
  const noData = xTitle({ stepMs: 500, intervalMs: null, count: 0, locale: "en" });
  assert.equal(noData.params.interval, "0.5 sec");
});

test("judul X: bucket 0,5 dtk memakai jumlah baris ringkasan agar sama dengan tile rata-rata", () => {
  const live = xTitle({ stepMs: 500, intervalMs: 500, count: 693, rawCount: 694, locale: "id" });
  assert.equal(live.params.count, "694");
  const pending = xTitle({ stepMs: 500, intervalMs: 500, count: 693, rawCount: null, locale: "id" });
  assert.equal(pending.params.count, "693");
  const week = xTitle({ stepMs: 5000, intervalMs: 5000, count: 120_000, rawCount: 175_648, locale: "id" });
  assert.equal(week.params.count, "120.000");
});

test("judul Y per sensor", () => {
  assert.equal(yTitleKey("mq4"), "chart.yAdc");
  assert.equal(yTitleKey("temp"), "chart.yTemp");
  assert.equal(yTitleKey("hum"), "chart.yHum");
});

const display = (value: number | null, isLastValid: boolean, at: string | null) => ({
  value,
  isLastValid,
  at,
});

test("banner DHT: hanya bila suhu/kelembapan SENSOR_ERROR; menyebut data valid terakhir", () => {
  const ok = { temperatureC: { quality: "OK" }, humidityPercent: { quality: "OK" } };
  assert.equal(
    dhtBanner({ values: ok, temperature: display(30, false, null), humidity: display(60, false, null) }),
    null,
  );
  const failed = { temperatureC: { quality: "SENSOR_ERROR" }, humidityPercent: { quality: "OK" } };
  const banner = dhtBanner({
    values: failed,
    temperature: display(29.9, true, new Date(NOW).toISOString()),
    humidity: display(null, false, null),
  });
  assert.ok(banner);
  assert.deepEqual(
    banner.parts.map((part) => translate("id", part.key, part.params)),
    [
      "DHT-22 gagal membaca suhu/kelembapan — data valid terakhir 13:41:07 WIB.",
      "Angka redup pada kartu adalah nilai valid terakhir, bukan kondisi sekarang.",
      "Periksa sensor DHT (VCC/DATA/GND, pull-up).",
    ],
  );
  const none = dhtBanner({
    values: failed,
    temperature: display(null, false, null),
    humidity: display(null, false, null),
  });
  assert.deepEqual(
    none?.parts.map((part) => part.key),
    ["panel.dhtFailed", "panel.dhtNoValid", "panel.dhtCheck"],
  );
});

test("banner panel: offline (dengan aksi riwayat), server bermasalah, ingest, DHT — urut dan tanpa yang tidak berlaku", () => {
  assert.deepEqual(
    panelBanners({ anchor: "now", offlineSinceMs: null, isDegraded: false, ingestRejected: null, dht: null, locale: "id" }),
    [],
  );
  const all = panelBanners({
    anchor: "last-data",
    offlineSinceMs: NOW,
    isDegraded: true,
    ingestRejected: 7,
    dht: dhtBanner({
      values: { temperatureC: { quality: "SENSOR_ERROR" } },
      temperature: display(null, false, null),
      humidity: display(null, false, null),
    }),
    locale: "id",
  });
  assert.deepEqual(
    all.map((banner) => [banner.id, banner.action, banner.role]),
    [
      ["offline", "browse-history", "status"],
      ["degraded", null, "status"],
      ["ingest", null, "alert"],
      ["dht", null, "status"],
    ],
  );
  assert.equal(
    translate("id", all[0].parts[0].key, all[0].parts[0].params),
    "Perangkat offline sejak 8 Des 2026 13:41:07 WIB. Menampilkan data tersimpan terakhir.",
  );
  assert.match(translate("id", all[2].parts[0].key, all[2].parts[0].params), /\(7 pesan ditolak/);
  // Jendela riwayat (tersemat) bukan offline walau data lama.
  assert.deepEqual(
    panelBanners({ anchor: "pinned", offlineSinceMs: NOW, isDegraded: false, ingestRejected: null, dht: null, locale: "id" }),
    [],
  );
});
