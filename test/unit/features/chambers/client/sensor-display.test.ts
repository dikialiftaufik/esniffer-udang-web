/**
 * Aturan "angka mana yang tampil" pada kartu monitoring: nilai kini, nilai
 * valid terakhir, atau `--`.
 */

import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_LAST_VALID_AGE_MS,
  SENSOR_KEYS,
  displayCaption,
  isCurrentValue,
  resolveSensorDisplay,
  resolveSensorDisplays,
} from "../../../../../src/features/chambers/client/sensor-display.ts";

/** 08/12/2026 14:10:00 WIB. */
const NOW = Date.parse("2026-12-08T07:10:00.000Z");
const NOW_ISO = new Date(NOW).toISOString();
const RECENT = new Date(NOW - 5000).toISOString();
const OLD = new Date(NOW - MAX_LAST_VALID_AGE_MS - 60_000).toISOString();

test("nilai kini dipakai apa adanya dan bukan nilai lama", () => {
  const display = resolveSensorDisplay(
    { value: 27.5, quality: "OK", lastValid: { value: 26, measuredAt: RECENT } },
    RECENT,
    NOW,
  );
  assert.deepEqual(display, { value: 27.5, isLastValid: false, at: RECENT });
  assert.equal(isCurrentValue(display), true);
});

test("nilai kini null memakai nilai valid terakhir beserta waktunya", () => {
  const display = resolveSensorDisplay(
    {
      value: null,
      quality: "SENSOR_ERROR",
      lastValid: { value: 76, measuredAt: RECENT },
    },
    NOW_ISO,
    NOW,
  );
  assert.deepEqual(display, { value: 76, isLastValid: true, at: RECENT });
  assert.equal(isCurrentValue(display), false);
});

test("nilai valid terakhir yang terlalu tua tidak ditampilkan", () => {
  const display = resolveSensorDisplay(
    { value: null, quality: "SENSOR_ERROR", lastValid: { value: 76, measuredAt: OLD } },
    RECENT,
    NOW,
  );
  assert.deepEqual(display, { value: null, isLastValid: false, at: null });
});

test("tick SSE tanpa riwayat memakai lastValid dari reading /latest", () => {
  const display = resolveSensorDisplay(
    { value: null, quality: "SENSOR_ERROR" },
    null,
    NOW,
    { value: 26.8, measuredAt: RECENT },
  );
  assert.equal(display.value, 26.8);
  assert.equal(display.isLastValid, true);
  assert.equal(display.at, RECENT);
});

test("tanpa nilai kini dan tanpa nilai valid terakhir hasilnya --", () => {
  const display = resolveSensorDisplay({ value: null, quality: "MISSING" }, RECENT, NOW);
  assert.deepEqual(display, { value: null, isLastValid: false, at: null });
});

test("lastValid dengan tanggal rusak atau nilai bukan angka diabaikan", () => {
  assert.equal(
    resolveSensorDisplay(
      { value: null, lastValid: { value: Number.NaN, measuredAt: RECENT } },
      null,
      NOW,
    ).value,
    null,
  );
  assert.equal(
    resolveSensorDisplay(
      { value: null, lastValid: { value: 27, measuredAt: "bukan-tanggal" } },
      null,
      NOW,
    ).value,
    null,
  );
});

test("displayCaption hanya mengembalikan jam WIB angka itu; kalimatnya urusan kamus", () => {
  assert.equal(displayCaption({ value: 27.5, isLastValid: false, at: RECENT }), "14:09:55");
  assert.equal(displayCaption({ value: 27.5, isLastValid: true, at: RECENT }), "14:09:55");
  assert.equal(displayCaption({ value: null, isLastValid: false, at: null }), null);
  assert.equal(displayCaption({ value: 1, isLastValid: false, at: "bukan-waktu" }), null);
});

test("resolveSensorDisplays mengisi kelima kunci sensor", () => {
  const displays = resolveSensorDisplays({
    current: {
      temperatureC: { value: null, quality: "SENSOR_ERROR" },
      humidityPercent: { value: 76, quality: "OK" },
    },
    latest: {
      temperatureC: {
        value: null,
        quality: "SENSOR_ERROR",
        lastValid: { value: 26.55, measuredAt: RECENT },
      },
    },
    currentAt: RECENT,
    nowMs: NOW,
  });
  assert.deepEqual(Object.keys(displays).sort(), [...SENSOR_KEYS].sort());
  assert.equal(displays.temperatureC.value, 26.55);
  assert.equal(displays.temperatureC.isLastValid, true);
  assert.equal(displays.humidityPercent.value, 76);
  assert.equal(displays.humidityPercent.isLastValid, false);
  assert.equal(displays.mq4Raw.value, null);
});
