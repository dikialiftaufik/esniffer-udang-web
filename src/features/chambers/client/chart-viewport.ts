/**
 * Model viewport grafik (zoom dan geser) pada sumbu waktu. Semua fungsi murni:
 * viewport selalu berada di dalam `bounds` (jendela halaman) dan tidak lebih
 * sempit dari `minSpanMs`. Gestur dan keyboard ada di `useChartViewport`.
 */

export interface Viewport {
  fromMs: number;
  toMs: number;
}

/** Zoom masuk berhenti di sekian titik data pada layar. */
export const MIN_VIEW_POINTS = 8;
const MIN_VIEW_MS = 5_000;
/** Ruang di kiri dan kanan data saat "Sesuaikan ke data". */
const FIT_PADDING = 0.05;

/** Rentang terkecil viewport: `MIN_VIEW_POINTS` langkah bucket, minimal 5 dtk. */
export function minSpanMs(stepMs: number): number {
  return Math.max(MIN_VIEW_MS, MIN_VIEW_POINTS * stepMs);
}

const width = (v: Viewport) => v.toMs - v.fromMs;

/** Tarik viewport ke dalam `bounds` dengan lebar dijaga (dibatasi min dan lebar bounds). */
export function clampViewport(v: Viewport, bounds: Viewport, stepMs: number): Viewport {
  const full = width(bounds);
  const w = Math.min(Math.max(width(v), Math.min(minSpanMs(stepMs), full)), full);
  const fromMs = Math.min(Math.max(v.fromMs, bounds.fromMs), bounds.toMs - w);
  return { fromMs, toMs: fromMs + w };
}

/**
 * Ubah lebar dengan `factor` (< 1 memperbesar). Titik pada `anchorRatio` (0–1
 * dari kiri) tidak bergeser.
 */
export function zoomAt(v: Viewport, bounds: Viewport, anchorRatio: number, factor: number, stepMs: number): Viewport {
  const ratio = Math.min(Math.max(Number.isFinite(anchorRatio) ? anchorRatio : 0.5, 0), 1);
  const full = width(bounds);
  const next = Math.min(Math.max(width(v) * factor, Math.min(minSpanMs(stepMs), full)), full);
  const anchor = v.fromMs + ratio * width(v);
  return clampViewport({ fromMs: anchor - ratio * next, toMs: anchor + (1 - ratio) * next }, bounds, stepMs);
}

/** Geser `deltaMs` (positif = ke kanan, ke waktu lebih baru); lebar tetap, berhenti di tepi. */
export function panBy(v: Viewport, bounds: Viewport, deltaMs: number): Viewport {
  const w = width(v);
  const fromMs = Math.min(Math.max(v.fromMs + deltaMs, bounds.fromMs), bounds.toMs - w);
  return { fromMs, toMs: fromMs + w };
}

/** Viewport yang memuat seluruh data dengan sedikit ruang; tanpa data atau satu titik → `bounds`. */
export function fitTo(extent: { firstTs: number; lastTs: number } | null, bounds: Viewport, stepMs: number): Viewport {
  if (!extent || !(extent.lastTs > extent.firstTs)) return bounds;
  const span = extent.lastTs - extent.firstTs;
  const pad = span * FIT_PADDING;
  return clampViewport({ fromMs: extent.firstTs - pad, toMs: extent.lastTs + pad }, bounds, stepMs);
}

/** Viewport sama dengan jendela penuh (tidak sedang di-zoom). */
export function isFull(v: Viewport, bounds: Viewport): boolean {
  return v.fromMs === bounds.fromMs && v.toMs === bounds.toMs;
}

/** Mode live: pertahankan lebar, tempel ujung kanan ke jendela yang maju. */
export function followViewport(v: Viewport, bounds: Viewport): Viewport {
  const w = Math.min(width(v), width(bounds));
  return { fromMs: bounds.toMs - w, toMs: bounds.toMs };
}

/** Perintah keyboard grafik. */
export type KeyCommand = "zoomIn" | "zoomOut" | "panLeft" | "panRight" | "home" | "end" | "reset" | "fit";

const KEY_COMMANDS: Record<string, KeyCommand> = {
  "+": "zoomIn",
  "=": "zoomIn",
  "-": "zoomOut",
  _: "zoomOut",
  ArrowLeft: "panLeft",
  ArrowRight: "panRight",
  Home: "home",
  End: "end",
  "0": "reset",
  f: "fit",
  F: "fit",
};

/** Perintah untuk satu tombol, atau `null` bila tombol itu bukan milik grafik. */
export function keyCommand(key: string): KeyCommand | null {
  return KEY_COMMANDS[key] ?? null;
}

/** Kepekaan roda: faktor = exp(delta × ini); satu klik roda biasa (100) ≈ 14 %. */
const WHEEL_SENSITIVITY = 0.0015;
/** Satu peristiwa roda tidak boleh melompat lebih dari ini (px). */
const WHEEL_MAX_DELTA = 120;

export type WheelIntent = { kind: "pan"; px: number } | { kind: "zoom"; factor: number } | null;

/**
 * Arti satu peristiwa roda: geser (Shift + gulir atau gulir mendatar, dalam px)
 * atau zoom (faktor lebar; gulir ke atas < 1 = perbesar, seperti peta dan grafik pasar).
 */
export function wheelIntent(e: { deltaX: number; deltaY: number; deltaMode: number; shiftKey: boolean }): WheelIntent {
  const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
  const dx = e.deltaX * unit;
  const dy = e.deltaY * unit;
  const horizontal = e.shiftKey ? dy || dx : Math.abs(dx) > Math.abs(dy) ? dx : 0;
  if (horizontal !== 0) return { kind: "pan", px: horizontal };
  if (dy === 0) return null;
  const clamped = Math.max(-WHEEL_MAX_DELTA, Math.min(WHEEL_MAX_DELTA, dy));
  return { kind: "zoom", factor: Math.exp(clamped * WHEEL_SENSITIVITY) };
}

/** Dua ketukan dalam selang ini dan sedekat ini = ketuk ganda. */
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_PX = 24;

export interface Tap {
  at: number;
  x: number;
  y: number;
}

/** Apakah `next` melengkapi ketuk ganda setelah `prev`. */
export function isDoubleTap(prev: Tap, next: Tap): boolean {
  return next.at - prev.at < DOUBLE_TAP_MS && Math.hypot(next.x - prev.x, next.y - prev.y) < DOUBLE_TAP_PX;
}
