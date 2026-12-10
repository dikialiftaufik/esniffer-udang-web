/**
 * Pemilih rentang riwayat: preset dalam WIB, grid kalender, validasi rentang,
 * dan teks jam (24 jam untuk Indonesia, AM/PM untuk Inggris).
 */

import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_SPAN_MS,
  checkRange,
  dateTimeText,
  hourLabel,
  monthGrid,
  presetRange,
  wibMs,
  wibParts,
} from "../../../../../src/features/chambers/client/date-range.ts";

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
// Kamis, 10 Des 2026 12:34:56 WIB.
const NOW = wibMs(2026, 11, 10, 12, 34) + 56_000;

test("WIB: wibMs dan wibParts saling membalik (UTC+7 tetap)", () => {
  const ms = wibMs(2026, 11, 10, 8, 5);
  assert.equal(ms, Date.parse("2026-12-10T01:05:00.000Z"));
  assert.deepEqual(wibParts(ms), { year: 2026, month: 11, day: 10, hour: 8, minute: 5 });
});

test("preset: hari ini dan kemarin mengikuti tengah malam WIB; akhir dibulatkan ke menit", () => {
  const today = wibMs(2026, 11, 10);
  const now = wibMs(2026, 11, 10, 12, 34);
  assert.deepEqual(presetRange("today", NOW, 1), { fromMs: today, toMs: now });
  assert.deepEqual(presetRange("yesterday", NOW, 1), { fromMs: today - DAY, toMs: today - MIN });
});

test("preset: minggu ini mulai Senin (id) atau Minggu (en)", () => {
  assert.equal(presetRange("thisWeek", NOW, 1).fromMs, wibMs(2026, 11, 7));
  assert.equal(presetRange("thisWeek", NOW, 0).fromMs, wibMs(2026, 11, 6));
});

test("preset: 7/28 hari terakhir, bulan ini, bulan lalu, tahun ini", () => {
  const now = wibMs(2026, 11, 10, 12, 34);
  assert.equal(presetRange("last7Days", NOW, 1).fromMs, now - 7 * DAY);
  assert.equal(presetRange("last28Days", NOW, 1).fromMs, now - 28 * DAY);
  assert.equal(presetRange("thisMonth", NOW, 1).fromMs, wibMs(2026, 11, 1));
  assert.deepEqual(presetRange("lastMonth", NOW, 1), {
    fromMs: wibMs(2026, 10, 1),
    toMs: wibMs(2026, 11, 1) - MIN,
  });
  assert.equal(presetRange("thisYear", NOW, 1).fromMs, wibMs(2026, 0, 1));
});

test("grid bulan: 42 sel, mulai hari pertama minggu, tandai hari di luar bulan", () => {
  const grid = monthGrid(2026, 11, 1); // 1 Des 2026 = Selasa
  assert.equal(grid.length, 42);
  assert.deepEqual(grid[0], { year: 2026, month: 10, day: 30, inMonth: false });
  assert.deepEqual(grid[1], { year: 2026, month: 11, day: 1, inMonth: true });
  assert.equal(grid.filter((c) => c.inMonth).length, 31);
  assert.deepEqual(monthGrid(2026, 11, 0)[2], { year: 2026, month: 11, day: 1, inMonth: true });
});

test("validasi: akhir di masa depan dipotong ke sekarang", () => {
  assert.deepEqual(checkRange(NOW - DAY, NOW + DAY, NOW), { fromMs: NOW - DAY, toMs: NOW });
});

test("validasi: tidak lengkap, awal di masa depan, urutan terbalik, lebih dari 1 tahun", () => {
  assert.deepEqual(checkRange(Number.NaN, NOW, NOW), { errorKey: "picker.errorIncomplete" });
  assert.deepEqual(checkRange(NOW + MIN, NOW + DAY, NOW), { errorKey: "history.startError" });
  assert.deepEqual(checkRange(NOW - MIN, NOW - DAY, NOW), { errorKey: "picker.errorOrder" });
  assert.deepEqual(checkRange(NOW - DAY, NOW - DAY, NOW), { errorKey: "picker.errorOrder" });
  assert.deepEqual(checkRange(NOW - MAX_SPAN_MS - MIN, NOW, NOW), { errorKey: "picker.errorTooLong" });
  assert.deepEqual(checkRange(NOW - MAX_SPAN_MS, NOW, NOW), { fromMs: NOW - MAX_SPAN_MS, toMs: NOW });
});

test("jam: Indonesia 24 jam tanpa AM/PM; Inggris 12 jam dengan AM/PM", () => {
  assert.deepEqual([0, 8, 13, 23].map((h) => hourLabel(h, "id")), ["00", "08", "13", "23"]);
  assert.deepEqual([0, 8, 12, 23].map((h) => hourLabel(h, "en")), ["12 AM", "8 AM", "12 PM", "11 PM"]);
  const id = dateTimeText(wibMs(2026, 11, 7, 13, 1), "id");
  assert.match(id, /13:01$/);
  assert.doesNotMatch(id, /AM|PM/);
  assert.match(dateTimeText(wibMs(2026, 11, 7, 13, 1), "en"), /1:01 PM$/);
});
