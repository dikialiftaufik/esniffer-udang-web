import assert from "node:assert/strict";
import test from "node:test";
import { batchStatus, groupDone, nextTimepoint, parseTab, photoCategory, photoGroup, stageMinutes, stageRemainingMs } from "../../../../../src/features/batches/model/detail-view.ts";
import type { BatchDetail, GroupItem } from "../../../../../src/features/batches/model/view-types.ts";

const group = (storageCondition: string, statuses: string[], endedAtUtc: string | null = null) =>
  ({ storageCondition, endedAtUtc, sessions: statuses.map((status) => ({ status })) }) as unknown as GroupItem;
const batch = (...sampleGroups: GroupItem[]) => ({ sampleGroups }) as unknown as BatchDetail;
const times = (n: number, status: string) => Array.from({ length: n }, () => status);
const endedCold = group("cold", [], "2026-12-01T00:00:00.000Z");

test("tab tidak dikenal jatuh ke ringkasan", () => {
  assert.equal(parseTab("x"), "ringkasan");
  assert.equal(parseTab(null), "ringkasan");
  assert.equal(parseTab("foto"), "foto");
  assert.equal(parseTab("sr"), "sr");
  assert.equal(parseTab("sd"), "sd");
});

test("SR 9 tahap selesai dan SD diakhiri berarti selesai", () => {
  assert.equal(batchStatus(batch(group("room_temp", times(9, "complete")), endedCold)), "done");
});

test("tahap locked lama dihitung selesai", () => {
  assert.equal(groupDone(group("room_temp", times(9, "locked"))), true);
});

test("SR 9 tahap dengan satu incomplete masih aktif", () => {
  const room = group("room_temp", [...times(8, "complete"), "incomplete"]);
  assert.equal(batchStatus(batch(room, endedCold)), "active");
});

test("tahap tambahan yang berjalan membuat grup aktif lagi", () => {
  assert.equal(groupDone(group("cold", [...times(7, "complete"), "open"])), false);
});

test("grup yang tidak ada dianggap belum selesai", () => {
  assert.equal(batchStatus(batch(endedCold)), "active");
});

test("grup foto diambil dari groupId, atau dari tahap bila groupId kosong", () => {
  const room = { groupId: "G-SR", sessions: [{ sessionId: "s1" }] } as unknown as GroupItem;
  const cold = { groupId: "G-SD", sessions: [{ sessionId: "s2" }] } as unknown as GroupItem;
  const photo = (groupId: string | null, sessionId: string | null) => ({ url: "u", caption: "", groupId, sessionId });
  assert.equal(photoGroup(photo("G-SD", null), [room, cold]), cold);
  assert.equal(photoGroup(photo(null, "s1"), [room, cold]), room);
  assert.equal(photoGroup(photo(null, null), [room, cold]), null);
});

test("kategori foto: pemilik grup dulu, lalu akhiran caption, selain itu perjalanan", () => {
  const room = { groupId: "G-SR", storageCondition: "room_temp", sessions: [{ sessionId: "s1" }] } as unknown as GroupItem;
  const cold = { groupId: "G-SD", storageCondition: "cold", sessions: [] } as unknown as GroupItem;
  const of = (caption: string, groupId: string | null = null, sessionId: string | null = null) =>
    photoCategory({ url: "u", caption, groupId, sessionId }, [room, cold]);
  assert.equal(of("keberangkatan"), "journey");
  assert.equal(of("kondisi-awal-udang1"), "journey");
  assert.equal(of("coolbox", "G-SD"), "cold");
  assert.equal(of("lab", null, "s1"), "room");
  assert.equal(of("suhu-udang1-tahap1-sr"), "room");
  assert.equal(of("berat-udang1-tahap1-SD"), "cold");
});

const staged = (storageCondition: string, sessions: [string, number, string?][]) =>
  ({
    storageCondition,
    sessions: sessions.map(([timepointCode, elapsedHours, status = "complete"]) => ({ timepointCode, elapsedHours, status })),
  }) as unknown as GroupItem;
const hours = (list: number[]): [string, number][] => list.map((h) => [`H${h}`, h]);

test("tahap berikutnya: kosong H0, lalu urutan baku per kelompok", () => {
  assert.equal(nextTimepoint(staged("room_temp", [])), "H0");
  assert.equal(nextTimepoint(staged("room_temp", hours([0, 6, 12, 18, 24, 30, 36, 42, 48]))), "H54");
  assert.equal(nextTimepoint(staged("cold", hours([0, 12, 24, 36, 48, 60]))), "H72");
});

test("tahap berikutnya: dua grup tidak saling memengaruhi", () => {
  const room = staged("room_temp", hours([0, 6]));
  const cold = staged("cold", hours([0]));
  assert.equal(nextTimepoint(room), "H12");
  assert.equal(nextTimepoint(cold), "H12");
  assert.equal(nextTimepoint(room), "H12");
});

test("tahap berikutnya harus lebih akhir dari semua sesi, incomplete termasuk", () => {
  assert.equal(nextTimepoint(staged("room_temp", [["H0", 0, "incomplete"]])), "H6");
  assert.equal(nextTimepoint(staged("room_temp", hours([0, 12]))), "H18");
});

test("hitung mundur dan lama tahap", () => {
  const session = { startedAtUtc: "2026-01-01T00:00:00.000Z", endedAtUtc: null, durationSeconds: 600 } as never;
  const start = Date.parse("2026-01-01T00:00:00.000Z");
  assert.equal(stageRemainingMs(session, start + 60_000), 540_000);
  assert.equal(stageRemainingMs(session, start + 900_000), 0);
  assert.equal(stageMinutes(session), 10);
});
