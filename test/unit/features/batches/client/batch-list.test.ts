import assert from "node:assert/strict";
import test from "node:test";
import {
  apiQuery,
  nextSort,
  placeKey,
  progressCaption,
  readListState,
  writeListState,
  type ListState,
} from "../../../../../src/features/batches/client/batch-list.ts";

const read = (query: string) => readListState(new URLSearchParams(query));
const DEFAULTS: ListState = {
  q: "", status: "all", from: null, to: null, sort: null, order: "desc", page: 1, pageSize: 10,
};

test("URL: bawaan tidak ditulis; bolak-balik mempertahankan nilai", () => {
  assert.equal(writeListState(DEFAULTS).toString(), "");
  const state: ListState = {
    q: "Pasar Andir", status: "done", from: "2026-10-01", to: "2026-10-31",
    sort: "coldProgress", order: "asc", page: 3, pageSize: 25,
  };
  assert.deepEqual(read(writeListState(state).toString()), state);
});

test("URL: nilai tak sah jatuh ke bawaan", () => {
  assert.deepEqual(read("page=-1&pageSize=7&status=x&sort=x&order=x&from=2026-02-30&to=abc"), DEFAULTS);
  assert.equal(read(`q=${"a".repeat(150)}`).q.length, 100);
});

test("query API selalu memuat page dan pageSize", () => {
  assert.equal(apiQuery(DEFAULTS).toString(), "page=1&pageSize=10");
});

test("urutan: kolom sama dibalik; kolom baru naik, tanggal turun (dari bawaan: naik)", () => {
  assert.deepEqual(nextSort(DEFAULTS, "location"), { sort: "location", order: "asc", page: 1 });
  // Tampilan bawaan sudah menunjukkan "tanggal ▼", jadi klik pertama harus membaliknya.
  assert.deepEqual(nextSort(DEFAULTS, "procuredAt"), { sort: "procuredAt", order: "asc", page: 1 });
  assert.deepEqual(nextSort({ ...DEFAULTS, sort: "location", order: "asc" }, "procuredAt"), {
    sort: "procuredAt", order: "desc", page: 1,
  });
  assert.deepEqual(nextSort({ ...DEFAULTS, sort: "location", order: "asc" }, "location"), {
    sort: "location", order: "desc", page: 1,
  });
});

test("keterangan progress: lima keadaan", () => {
  const stage = { done: 0, total: 9, percent: 0, openStage: null, complete: false };
  assert.deepEqual(progressCaption({ ...stage, done: 2, openStage: 3 }), { kind: "running", stage: 3 });
  assert.deepEqual(progressCaption({ ...stage, complete: true }), { kind: "untested" });
  assert.equal(progressCaption({ ...stage, done: 9, percent: 100, complete: true }), null);
  assert.deepEqual(progressCaption(stage), { kind: "notStarted" });
  assert.deepEqual(progressCaption({ ...stage, done: 4 }), { kind: "count", done: 4, total: 9 });
});

test("nama lokasi: diawali jenis sumber, kecuali sudah disebut", () => {
  assert.equal(placeKey("market", "Ciroyom"), "batchList.place.market");
  assert.equal(placeKey("supermarket", "Pasar Modern"), "batchList.place.supermarket");
  assert.equal(placeKey("farm", "Indramayu"), "batchList.place.farm");
  assert.equal(placeKey("market", "pasar testing"), null);
  assert.equal(placeKey("market", "Pasarean"), "batchList.place.market");
  assert.equal(placeKey("farm", "Tambak Lorok"), null);
});
