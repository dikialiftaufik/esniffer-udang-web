/** Model viewport grafik: zoom, geser, sesuaikan ke data, dan ikut jendela live. */

import assert from "node:assert/strict";
import test from "node:test";
import {
  clampViewport,
  fitTo,
  followViewport,
  isDoubleTap,
  isFull,
  keyCommand,
  minSpanMs,
  panBy,
  wheelIntent,
  zoomAt,
} from "../../../../../src/features/chambers/client/chart-viewport.ts";

const MIN = 60_000;
const T0 = Date.UTC(2026, 11, 16, 14, 0, 0);
const bounds = { fromMs: T0, toMs: T0 + 15 * MIN };
const STEP = 500;

test("zoom masuk menjaga titik jangkar tetap di tempatnya", () => {
  const view = zoomAt(bounds, bounds, 0.25, 0.5, STEP);
  const anchorBefore = bounds.fromMs + 0.25 * (bounds.toMs - bounds.fromMs);
  const anchorAfter = view.fromMs + 0.25 * (view.toMs - view.fromMs);
  assert.ok(Math.abs(anchorBefore - anchorAfter) <= 1);
  assert.equal(view.toMs - view.fromMs, 7.5 * MIN);
});

test("zoom keluar tidak melewati batas; zoom masuk berhenti di rentang minimum", () => {
  const zoomed = zoomAt(bounds, bounds, 0.5, 0.5, STEP);
  const out = zoomAt(zoomed, bounds, 0.5, 100, STEP);
  assert.deepEqual(out, bounds);
  let view = bounds;
  for (let i = 0; i < 40; i++) view = zoomAt(view, bounds, 0.5, 0.5, STEP);
  assert.equal(view.toMs - view.fromMs, minSpanMs(STEP));
  assert.ok(view.fromMs >= bounds.fromMs && view.toMs <= bounds.toMs);
});

test("rentang minimum: delapan titik data, tidak kurang dari 5 dtk", () => {
  assert.equal(minSpanMs(500), 5_000);
  assert.equal(minSpanMs(5_000), 40_000);
});

test("geser menjaga lebar dan berhenti di kedua tepi", () => {
  const view = zoomAt(bounds, bounds, 0.5, 0.25, STEP);
  const width = view.toMs - view.fromMs;
  const right = panBy(view, bounds, 100 * MIN);
  assert.equal(right.toMs, bounds.toMs);
  assert.equal(right.toMs - right.fromMs, width);
  const left = panBy(view, bounds, -100 * MIN);
  assert.equal(left.fromMs, bounds.fromMs);
  assert.equal(left.toMs - left.fromMs, width);
  const mid = panBy(view, bounds, 10_000);
  assert.equal(mid.fromMs, view.fromMs + 10_000);
});

test("sesuaikan ke data: data di ujung kanan jendela memenuhi layar", () => {
  const extent = { firstTs: bounds.toMs - 2.5 * MIN, lastTs: bounds.toMs - 5_000 };
  const view = fitTo(extent, bounds, STEP);
  const dataSpan = extent.lastTs - extent.firstTs;
  const width = view.toMs - view.fromMs;
  assert.ok(width >= dataSpan && width <= dataSpan * 1.25, `${width / dataSpan}`);
  assert.ok(view.fromMs <= extent.firstTs && view.toMs >= extent.lastTs);
  assert.ok(view.fromMs >= bounds.fromMs && view.toMs <= bounds.toMs);
});

test("sesuaikan ke data: tanpa data atau satu titik → kembali ke batas penuh", () => {
  assert.deepEqual(fitTo(null, bounds, STEP), bounds);
  assert.deepEqual(fitTo({ firstTs: T0 + MIN, lastTs: T0 + MIN }, bounds, STEP), bounds);
});

test("clamp: viewport di luar batas ditarik masuk dengan lebar tetap", () => {
  const out = clampViewport({ fromMs: T0 - 5 * MIN, toMs: T0 + 5 * MIN }, bounds, STEP);
  assert.equal(out.fromMs, bounds.fromMs);
  assert.equal(out.toMs - out.fromMs, 10 * MIN);
  const huge = clampViewport({ fromMs: T0 - MIN, toMs: T0 + 60 * MIN }, bounds, STEP);
  assert.deepEqual(huge, bounds);
});

test("isFull: hanya bila viewport sama dengan batas", () => {
  assert.equal(isFull(bounds, bounds), true);
  assert.equal(isFull(zoomAt(bounds, bounds, 0.5, 0.5, STEP), bounds), false);
});

test("mode live: lebar dipertahankan dan ujung kanan menempel ke jendela yang maju", () => {
  const view = { fromMs: bounds.toMs - 2 * MIN, toMs: bounds.toMs };
  const next = { fromMs: bounds.fromMs + 3_000, toMs: bounds.toMs + 3_000 };
  const followed = followViewport(view, next);
  assert.equal(followed.toMs, next.toMs);
  assert.equal(followed.toMs - followed.fromMs, 2 * MIN);
});

test("keyCommand memetakan tombol grafik dan mengabaikan lainnya", () => {
  assert.equal(keyCommand("+"), "zoomIn");
  assert.equal(keyCommand("-"), "zoomOut");
  assert.equal(keyCommand("ArrowLeft"), "panLeft");
  assert.equal(keyCommand("F"), "fit");
  assert.equal(keyCommand("0"), "reset");
  assert.equal(keyCommand("a"), null);
});

test("wheelIntent: gulir tegak = zoom, Shift atau mendatar = geser, nol = abaikan", () => {
  const base = { deltaX: 0, deltaY: 0, deltaMode: 0, shiftKey: false };
  assert.equal(wheelIntent(base), null);
  const up = wheelIntent({ ...base, deltaY: -100 });
  assert.ok(up?.kind === "zoom" && up.factor < 1);
  const down = wheelIntent({ ...base, deltaY: 100 });
  assert.ok(down?.kind === "zoom" && down.factor > 1);
  assert.deepEqual(wheelIntent({ ...base, deltaY: 40, shiftKey: true }), { kind: "pan", px: 40 });
  assert.deepEqual(wheelIntent({ ...base, deltaX: 30 }), { kind: "pan", px: 30 });
});

test("wheelIntent membatasi lompatan satu peristiwa", () => {
  const base = { deltaX: 0, deltaMode: 0, shiftKey: false };
  const a = wheelIntent({ ...base, deltaY: 5_000 });
  const b = wheelIntent({ ...base, deltaY: 120 });
  assert.deepEqual(a, b);
});

test("isDoubleTap butuh waktu dan jarak yang dekat", () => {
  const first = { at: 1_000, x: 10, y: 10 };
  assert.equal(isDoubleTap(first, { at: 1_200, x: 12, y: 11 }), true);
  assert.equal(isDoubleTap(first, { at: 1_400, x: 12, y: 11 }), false);
  assert.equal(isDoubleTap(first, { at: 1_200, x: 80, y: 10 }), false);
});
