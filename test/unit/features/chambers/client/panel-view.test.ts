/**
 * Model teks panel grafik: baris jendela, catatan mode, chip koneksi, label
 * rentang panjang, tile statistik, dan navigasi riwayat.
 */

import assert from "node:assert/strict";
import test from "node:test";
import { translate } from "../../../../../src/client/i18n/translate.ts";
import {
  canGoNext,
  historyStartFor,
  parseStart,
  shiftStart,
} from "../../../../../src/features/chambers/client/history-nav.ts";
import {
  connectionChip,
  liveSpan,
  modeNote,
  windowParams,
} from "../../../../../src/features/chambers/client/panel-view.ts";
import { rangeLabel } from "../../../../../src/features/chambers/client/range-label.ts";
import { formatPercent, statTiles } from "../../../../../src/features/chambers/client/stat-tiles.ts";
import type { MetricSummary } from "../../../../../src/shared/telemetry/summary.ts";

const MIN = 60_000;
// 13:41:07 WIB, Selasa 8 Des 2026.
const NOW = Date.UTC(2026, 11, 8, 6, 41, 7);
const at = (ms: number) => new Date(ms).toISOString();

test("baris jendela: hari sama → tanggal sekali; beda hari → dua tanggal", () => {
  assert.deepEqual(windowParams("id", NOW - 15 * MIN, NOW), {
    from: "8 Des 2026 13:26:07",
    to: "13:41:07",
  });
  assert.deepEqual(windowParams("en", NOW - 24 * 60 * MIN, NOW), {
    from: "7 Dec 2026 13:41:07",
    to: "8 Dec 2026 13:41:07",
  });
});

test("rentang Terkini: hari + tanggal sekali bila sehari; dua ujung lengkap bila lewat tengah malam", () => {
  const id = liveSpan("id", NOW - 60 * MIN, NOW);
  assert.equal(translate("id", id.key, id.params), "Selasa, 8 Des 2026 · 12:41–13:41 WIB");
  const en = liveSpan("en", NOW - 60 * MIN, NOW);
  assert.equal(translate("en", en.key, en.params), "Tuesday, 8 Dec 2026 · 12:41 PM–1:41 PM WIB");
  const cross = liveSpan("id", NOW - 24 * 60 * MIN, NOW);
  assert.equal(
    translate("id", cross.key, cross.params),
    "Senin, 7 Des 2026 13:41 – Selasa, 8 Des 2026 13:41 WIB",
  );
});

test("catatan mode: live dengan cadence, riwayat, offline", () => {
  assert.deepEqual(modeNote("now", "0,5 dtk"), {
    key: "panel.liveCadence",
    params: { interval: "0,5 dtk" },
  });
  assert.deepEqual(modeNote("now", null), { key: "panel.modeLive", params: {} });
  assert.equal(modeNote("pinned", "1 dtk").key, "panel.historyNote");
  assert.equal(modeNote("last-data", "1 dtk").key, "panel.offlineNote");
});

test("chip koneksi: online, offline dengan waktu terakhir terlihat, tidak diketahui, tanpa perangkat", () => {
  assert.deepEqual(connectionChip({ state: "ONLINE", lastSeenAt: at(NOW) }, "id"), {
    tone: "on",
    key: "panel.online",
    params: {},
  });
  const off = connectionChip({ state: "OFFLINE", lastSeenAt: at(NOW) }, "id");
  assert.equal(off.tone, "off");
  assert.equal(
    translate("id", off.key, off.params),
    "Terputus · 8 Des 2026 13:41:07 WIB",
  );
  assert.equal(connectionChip({ state: "OFFLINE", lastSeenAt: null }, "id").params.time, "—");
  assert.deepEqual(connectionChip({ state: "UNKNOWN", lastSeenAt: null }, "id"), {
    tone: "neutral",
    key: "panel.unknown",
    params: {},
  });
  assert.equal(connectionChip(null, "id").key, "page.noDevice");
});

test("chip ONLINE netral saat jendela berhenti di data terakhir (banner offline tampil)", () => {
  const online = { state: "ONLINE" as const, lastSeenAt: at(NOW) };
  const stale = connectionChip(online, "id", "last-data");
  assert.equal(stale.tone, "neutral");
  assert.equal(translate("id", stale.key, stale.params), "Terhubung · tanpa data baru");
  assert.equal(translate("en", stale.key, stale.params), "Online · no new data");
  assert.equal(connectionChip(online, "id", "now").tone, "on");
  assert.equal(connectionChip(online, "id", "pinned").tone, "on");
  // OFFLINE tetap merah: sejalan dengan banner.
  assert.equal(connectionChip({ state: "OFFLINE", lastSeenAt: null }, "id", "last-data").tone, "off");
});

test("label rentang panjang memakai kata lengkap", () => {
  const id = (key: string) => rangeLabel(key as never, (k, p) => translate("id", k, p), "long");
  const en = (key: string) => rangeLabel(key as never, (k, p) => translate("en", k, p), "long");
  assert.equal(id("15m"), "15 menit");
  assert.equal(id("1h"), "1 jam");
  assert.equal(en("1m"), "1 minute");
  assert.equal(en("16h"), "16 hours");
  assert.equal(en("1w"), "1 week");
});

const point = (value: number, ms: number) => ({ value, at: at(ms) });
const metric: MetricSummary = {
  count: 1801,
  first: point(2365, NOW - 15 * MIN),
  last: point(2324, NOW),
  min: point(2291, NOW - 5 * MIN - 10_000),
  max: point(2373, NOW - 14 * MIN - 48_000),
  avg: 2327.4,
};

test("tile: nilai, jam, jumlah titik, dan perubahan persen dari ringkasan", () => {
  const tiles = statTiles({ metric, decimals: 0, unit: "ADC", locale: "id", withDate: false });
  assert.deepEqual(
    tiles.map((tile) => [tile.labelKey, tile.value]),
    [
      ["stats.latest", "2.324 ADC"],
      ["stats.lowest", "2.291 ADC"],
      ["stats.highest", "2.373 ADC"],
      ["stats.average", "2.327 ADC"],
      ["stats.change", "−1,7%"],
    ],
  );
  const sub = tiles.map((tile) => (tile.sub ? translate("id", tile.sub.key, tile.sub.params) : null));
  assert.deepEqual(sub, [
    "13:41:07 WIB",
    "13:35:57 WIB",
    "13:26:19 WIB",
    "Dari 1.801 titik data",
    "Dibanding awal rentang",
  ]);
});

test("tile: withDate menyebut hari dan tanggal; DHT satu desimal", () => {
  const tiles = statTiles({
    metric: { ...metric, last: point(30.62, NOW), min: point(29.95, NOW), max: point(31, NOW), avg: 30.4 },
    decimals: 1,
    unit: "°C",
    locale: "en",
    withDate: true,
  });
  assert.equal(tiles[0].value, "30.6 °C");
  assert.equal(tiles[1].value, "30.0 °C");
  assert.deepEqual(tiles[0].sub, { key: "stats.atTime", params: { time: "Tuesday, 8 Dec 2026 13:41:07" } });
});

test("tile: tanpa data → —; satu titik atau awal nol → perubahan —", () => {
  const empty: MetricSummary = { count: 0, first: null, last: null, min: null, max: null, avg: null };
  const tiles = statTiles({ metric: empty, decimals: 0, unit: "ADC", locale: "id", withDate: false });
  assert.deepEqual(
    tiles.map((tile) => tile.value),
    ["—", "—", "—", "—", "—"],
  );
  assert.equal(tiles[0].sub, null);
  assert.equal(statTiles({ metric: null, decimals: 0, unit: "ADC", locale: "id", withDate: false })[4].value, "—");
  const one = { ...metric, count: 1, first: metric.last };
  assert.equal(statTiles({ metric: one, decimals: 0, unit: "ADC", locale: "id", withDate: false })[4].value, "—");
  const zero = { ...metric, first: point(0, NOW - MIN) };
  assert.equal(statTiles({ metric: zero, decimals: 0, unit: "ADC", locale: "id", withDate: false })[4].value, "—");
});

test("persen perubahan: tanda plus/minus dan nol datar", () => {
  assert.equal(formatPercent("id", 12.345), "+12,3%");
  assert.equal(formatPercent("en", -0.04), "0.0%");
  assert.equal(formatPercent("en", -3.21), "−3.2%");
  assert.equal(formatPercent("id", null), "—");
});

test("navigasi riwayat: awal riwayat = awal jendela dibulatkan ke menit", () => {
  assert.equal(
    historyStartFor({ fromMs: NOW - 15 * MIN, toMs: NOW, anchor: "now" }),
    Date.UTC(2026, 11, 8, 6, 26, 0),
  );
});

test("navigasi riwayat: geser tepat satu rentang; berikutnya hanya bila awal baru tidak di masa depan", () => {
  const start = NOW - 60 * MIN;
  assert.equal(shiftStart(start, 15 * MIN, -1), start - 15 * MIN);
  assert.equal(shiftStart(start, 15 * MIN, 1), start + 15 * MIN);
  assert.equal(canGoNext(start, 60 * MIN, NOW), true);
  assert.equal(canGoNext(start + 1, 60 * MIN, NOW), false);
});

test("input mulai: waktu WIB sah diterima, kosong/tidak lengkap dan masa depan ditolak", () => {
  assert.deepEqual(parseStart("2026-12-08T13:00", NOW), { startMs: Date.UTC(2026, 11, 8, 6, 0, 0) });
  assert.deepEqual(parseStart("", NOW), { errorKey: "history.startInvalid" });
  assert.deepEqual(parseStart("2026-12-08", NOW), { errorKey: "history.startInvalid" });
  assert.deepEqual(parseStart("2026-12-08T13:42", NOW), { errorKey: "history.startError" });
});
