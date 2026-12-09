/**
 * Pesan state grafik: tidak ada baris, dan "ada baris tetapi sensor terpilih
 * tanpa nilai" — kasus terakhir dulu tampil sebagai kanvas kosong. Modul
 * mengembalikan kunci kamus + parameter; teksnya urusan pemanggil (`t`).
 */

import assert from "node:assert/strict";
import test from "node:test";
import { chartNotice } from "../../../../../src/features/chambers/client/chart-notice.ts";
import { translate } from "../../../../../src/client/i18n/translate.ts";

const BASE = {
  hasRows: true,
  hasValues: true,
  pinned: false,
  lastMeasuredAt: "2026-12-08T07:05:12.000Z",
  rangeLabel: "1 menit",
  sensor: "MQ-4",
  locale: "id" as const,
};

test("jendela dengan nilai dirender sebagai grafik (tanpa pesan)", () => {
  assert.equal(chartNotice(BASE), null);
});

test("ada baris tetapi sensor tanpa nilai: kunci menyebut sensor dan rentang, aksi sematkan data terakhir", () => {
  const notice = chartNotice({ ...BASE, hasValues: false });
  assert.ok(notice);
  assert.equal(notice.key, "notice.noValues");
  assert.deepEqual(notice.params, { range: "1 menit", sensor: "MQ-4" });
  assert.equal(notice.action, "pin-last");
  assert.match(translate("id", notice.key, notice.params), /MQ-4 tidak punya nilai/);
});

test("sensor tanpa nilai tanpa pembacaan terdahulu: tanpa aksi", () => {
  const notice = chartNotice({ ...BASE, hasValues: false, lastMeasuredAt: null });
  assert.ok(notice);
  assert.equal(notice.action, null);
});

test("sensor tanpa nilai pada jendela tersemat: tawarkan kembali live", () => {
  const notice = chartNotice({ ...BASE, hasValues: false, pinned: true });
  assert.ok(notice);
  assert.equal(notice.key, "notice.noValuesPinned");
  assert.equal(notice.action, "unpin");
});

test("tidak ada baris pada jendela tersemat: tawarkan kembali live", () => {
  const notice = chartNotice({ ...BASE, hasRows: false, hasValues: false, pinned: true });
  assert.ok(notice);
  assert.equal(notice.key, "notice.emptyPinned");
  assert.equal(notice.action, "unpin");
});

test("tidak ada baris tetapi ada pembacaan terdahulu: waktu terakhir dalam bahasa aktif", () => {
  const notice = chartNotice({ ...BASE, hasRows: false, hasValues: false });
  assert.ok(notice);
  assert.equal(notice.key, "notice.emptyLast");
  assert.deepEqual(notice.params, { range: "1 menit", time: "8 Des 2026 14:05:12" });
  assert.equal(notice.action, "pin-last");
  assert.equal(
    translate("id", notice.key, notice.params),
    "Tidak ada data sensor pada rentang 1 menit. Data terakhir tercatat 8 Des 2026 14:05:12 WIB.",
  );
  const en = chartNotice({ ...BASE, hasRows: false, hasValues: false, locale: "en" });
  assert.equal(en?.params.time, "8 Dec 2026 14:05:12");
});

test("belum pernah ada data: pesan singkat tanpa aksi", () => {
  const notice = chartNotice({ ...BASE, hasRows: false, hasValues: false, lastMeasuredAt: null });
  assert.ok(notice);
  assert.equal(notice.key, "notice.empty");
  assert.equal(translate("id", notice.key, notice.params), "Tidak ada data sensor pada rentang 1 menit.");
  assert.equal(notice.action, null);
});
