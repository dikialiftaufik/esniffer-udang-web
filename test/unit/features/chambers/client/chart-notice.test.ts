/**
 * Pesan state grafik: memuat, gagal, tidak ada baris, dan "ada baris tetapi
 * semua sensor error" — kasus terakhir dulu tampil sebagai kanvas kosong.
 */

import assert from "node:assert/strict";
import test from "node:test";
import { chartNotice } from "../../../../../src/features/chambers/client/chart-notice.ts";

const BASE = {
  hasRows: true,
  hasValues: true,
  pinned: false,
  lastMeasuredAt: "2026-12-08T07:05:12.000Z",
  rangeLabel: "1m",
};

test("jendela dengan nilai dirender sebagai grafik (tanpa pesan)", () => {
  assert.equal(chartNotice(BASE), null);
});

test("ada baris tetapi semua sensor error: pesan menyebut rentang, aksi sematkan data terakhir", () => {
  const notice = chartNotice({ ...BASE, hasValues: false });
  assert.ok(notice);
  assert.match(notice.message, /semua sensor melaporkan error/);
  assert.match(notice.message, /rentang 1m/);
  assert.equal(notice.action, "pin-last");
});

test("semua sensor error tanpa pembacaan terdahulu: tanpa aksi", () => {
  const notice = chartNotice({
    ...BASE,
    hasValues: false,
    lastMeasuredAt: null,
  });
  assert.ok(notice);
  assert.equal(notice.action, null);
});

test("semua sensor error pada jendela tersemat: tawarkan kembali live", () => {
  const notice = chartNotice({ ...BASE, hasValues: false, pinned: true });
  assert.ok(notice);
  assert.match(notice.message, /jendela data terakhir ini/);
  assert.equal(notice.action, "unpin");
});

test("tidak ada baris pada jendela tersemat: tawarkan kembali live", () => {
  const notice = chartNotice({
    ...BASE,
    hasRows: false,
    hasValues: false,
    pinned: true,
  });
  assert.ok(notice);
  assert.match(notice.message, /Tidak ada data sensor/);
  assert.equal(notice.action, "unpin");
});

test("tidak ada baris tetapi ada pembacaan terdahulu: sebut waktu terakhirnya", () => {
  const notice = chartNotice({ ...BASE, hasRows: false, hasValues: false });
  assert.ok(notice);
  assert.match(notice.message, /Tidak ada data sensor pada rentang 1m/);
  assert.match(notice.message, /08\/12\/2026 14:05:12 WIB/);
  assert.equal(notice.action, "pin-last");
});

test("belum pernah ada data: pesan singkat tanpa aksi", () => {
  const notice = chartNotice({
    ...BASE,
    hasRows: false,
    hasValues: false,
    lastMeasuredAt: null,
  });
  assert.ok(notice);
  assert.equal(notice.message, "Tidak ada data sensor pada rentang 1m.");
  assert.equal(notice.action, null);
});
