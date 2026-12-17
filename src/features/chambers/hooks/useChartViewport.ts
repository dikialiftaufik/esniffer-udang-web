"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import {
  clampViewport,
  fitTo,
  followViewport,
  isFull,
  panBy,
  zoomAt,
  type Viewport,
} from "../client/chart-viewport";

/** Faktor lebar per tekan +/− (< 1 memperbesar). */
const ZOOM_STEP = 0.5;
/** Geser keyboard per tekan: seperlima lebar viewport. */
const KEY_PAN_FRACTION = 0.2;
/** Kepekaan roda: faktor = exp(delta × ini); satu klik roda biasa (100) ≈ 14 %. */
const WHEEL_SENSITIVITY = 0.0015;
/** Satu peristiwa roda tidak boleh melompat lebih dari ini (px). */
const WHEEL_MAX_DELTA = 120;
/** Lama kursor zoom bertahan setelah roda/cubit berhenti. */
const ZOOM_CURSOR_MS = 400;
/** Dua ketukan dalam selang ini dan sedekat ini = ketuk ganda. */
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_PX = 24;
/** Gerak (px) sebelum satu jari dianggap menggeser, bukan mengetuk untuk memeriksa. */
const DRAG_THRESHOLD_PX = 4;

interface UseChartViewportArgs {
  /** Jendela halaman (termasuk ruang kosong kanan); viewport selalu di dalamnya. */
  bounds: Viewport;
  stepMs: number;
  /** Jendela live (bergeser): viewport bisa "ikut" ujung kanan. */
  live: boolean;
  /** Ganti nilainya (sensor, rentang, mode, jendela tersemat) → kembali ke tampilan penuh. */
  resetKey: string;
  /** Rentang waktu data nyata sensor terpilih, dibaca hanya saat "Sesuaikan" (tombol F). */
  getExtent: () => { firstTs: number; lastTs: number } | null;
  /** Ruang di kiri dan kanan area plot (px) di dalam wadah, untuk jangkar zoom. */
  insetLeft: number;
  insetRight: number;
}

interface State {
  key: string;
  custom: Viewport | null;
  /** Ujung kanan ikut jendela live. */
  follow: boolean;
}

/**
 * Zoom dan geser grafik. Tanpa interaksi, viewport = jendela penuh. Saat live,
 * viewport yang menempel di ujung kanan ikut bergeser; menggeser menjauhinya
 * membekukan tampilan ("terlepas") sampai pengguna kembali ke terkini.
 *
 * Gestur (tanpa tombol): gulir roda atau cubit memperbesar/memperkecil di titik
 * kursor, seret atau Shift + gulir menggeser, ketuk dua kali menyetel ulang;
 * keyboard + − ← → 0 F Home End. Kursor: crosshair, kaca pembesar +/− saat zoom,
 * tangan saat menyeret.
 *
 * Halus: semua perubahan gestur dikumpulkan dan diterapkan sekali per frame
 * (`requestAnimationFrame`), bukan sekali per peristiwa mouse/roda.
 */
export function useChartViewport({
  bounds,
  stepMs,
  live,
  resetKey,
  getExtent,
  insetLeft,
  insetRight,
}: UseChartViewportArgs) {
  const [state, setState] = useState<State>({ key: resetKey, custom: null, follow: false });
  const custom = state.key === resetKey ? state.custom : null;
  const follow = state.key === resetKey && state.follow;

  const { fromMs, toMs } = bounds;
  const boundsMemo = useMemo<Viewport>(() => ({ fromMs, toMs }), [fromMs, toMs]);
  const view = useMemo<Viewport>(() => {
    if (!custom) return boundsMemo;
    return live && follow ? followViewport(custom, boundsMemo) : clampViewport(custom, boundsMemo, stepMs);
  }, [custom, follow, live, boundsMemo, stepMs]);

  // Nilai terbaru untuk handler gestur (listener asli tidak ikut render).
  const latest = useRef({ view, boundsMemo, stepMs, live, resetKey, insetLeft, insetRight });
  useEffect(() => {
    latest.current = { view, boundsMemo, stepMs, live, resetKey, insetLeft, insetRight };
  });

  /** Terapkan viewport baru; mendekati ujung kanan jendela live berarti "ikut". */
  const commit = useCallback((next: Viewport) => {
    const { boundsMemo: b, stepMs: s, live: isLive, resetKey: key } = latest.current;
    const full = isFull(next, b);
    const nearRight = next.toMs >= b.toMs - Math.max(2 * s, 1_000);
    // Optimistis: gestur berikutnya sebelum render ulang tetap bertolak dari sini.
    latest.current = { ...latest.current, view: next };
    setState({ key, custom: full ? null : next, follow: isLive && nearRight && !full });
  }, []);

  // --- Pengumpul per frame ---
  const pending = useRef({ zoom: 1, anchor: 0.5, pan: 0 });
  const frame = useRef<number | null>(null);
  const flush = useCallback(() => {
    frame.current = null;
    const { zoom, anchor, pan: panMs } = pending.current;
    pending.current = { zoom: 1, anchor: 0.5, pan: 0 };
    const { view: v, boundsMemo: b, stepMs: s } = latest.current;
    let next = v;
    if (zoom !== 1) next = zoomAt(next, b, anchor, zoom, s);
    if (panMs !== 0) next = panBy(next, b, panMs);
    if (next.fromMs !== v.fromMs || next.toMs !== v.toMs) commit(next);
  }, [commit]);
  const schedule = useCallback(() => {
    if (frame.current === null) frame.current = requestAnimationFrame(flush);
  }, [flush]);
  const queueZoom = useCallback(
    (factor: number, ratio: number) => {
      pending.current.zoom *= factor;
      pending.current.anchor = ratio;
      schedule();
    },
    [schedule],
  );
  const queuePan = useCallback(
    (deltaMs: number) => {
      pending.current.pan += deltaMs;
      schedule();
    },
    [schedule],
  );

  const zoomNow = useCallback(
    (factor: number, ratio = 0.5) => {
      const { view: v, boundsMemo: b, stepMs: s } = latest.current;
      commit(zoomAt(v, b, ratio, factor, s));
    },
    [commit],
  );
  const panNow = useCallback(
    (deltaMs: number) => {
      const { view: v, boundsMemo: b } = latest.current;
      commit(panBy(v, b, deltaMs));
    },
    [commit],
  );

  const reset = useCallback(() => {
    pending.current = { zoom: 1, anchor: 0.5, pan: 0 };
    setState({ key: latest.current.resetKey, custom: null, follow: false });
  }, []);
  const fit = useCallback(() => {
    const { boundsMemo: b, stepMs: s } = latest.current;
    commit(fitTo(getExtent(), b, s));
  }, [commit, getExtent]);
  const backToLive = useCallback(() => {
    const { view: v, boundsMemo: b, resetKey: key } = latest.current;
    setState({ key, custom: followViewport(v, b), follow: true });
  }, []);

  // --- Gestur ---
  const [element, setElement] = useState<HTMLElement | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef({ moved: false, startX: 0 });
  const pinchDistance = useRef(0);
  const lastTap = useRef({ at: 0, x: 0, y: 0 });

  // Kursor mengikuti aksi: crosshair (diam), kaca pembesar +/− saat zoom, tangan saat menyeret.
  const [zooming, setZooming] = useState<"zoom-in" | "zoom-out" | null>(null);
  const [dragging, setDragging] = useState(false);
  const zoomTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (zoomTimer.current) clearTimeout(zoomTimer.current);
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    },
    [],
  );
  const flashZoom = useCallback((factor: number) => {
    setZooming(factor < 1 ? "zoom-in" : "zoom-out");
    if (zoomTimer.current) clearTimeout(zoomTimer.current);
    zoomTimer.current = setTimeout(() => setZooming(null), ZOOM_CURSOR_MS);
  }, []);

  /** Posisi x klien → 0–1 di area plot. */
  const ratioOf = useCallback(
    (clientX: number) => {
      const rect = element?.getBoundingClientRect();
      if (!rect) return 0.5;
      const left = rect.left + latest.current.insetLeft;
      const width = rect.width - latest.current.insetLeft - latest.current.insetRight;
      return width > 0 ? Math.min(Math.max((clientX - left) / width, 0), 1) : 0.5;
    },
    [element],
  );
  const plotWidth = useCallback(() => {
    const rect = element?.getBoundingClientRect();
    return rect ? Math.max(rect.width - latest.current.insetLeft - latest.current.insetRight, 1) : 1;
  }, [element]);

  // Roda harus non-passive agar halaman tidak ikut menggulir saat grafik di-zoom.
  useEffect(() => {
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
      const dx = event.deltaX * unit;
      const dy = event.deltaY * unit;
      const horizontal = event.shiftKey ? dy || dx : Math.abs(dx) > Math.abs(dy) ? dx : 0;
      if (horizontal !== 0) {
        event.preventDefault();
        const { view: v } = latest.current;
        queuePan((horizontal / plotWidth()) * (v.toMs - v.fromMs));
        return;
      }
      if (dy === 0) return;
      event.preventDefault();
      const clamped = Math.max(-WHEEL_MAX_DELTA, Math.min(WHEEL_MAX_DELTA, dy));
      // Gulir ke atas / cubit melebar = perbesar (lebar < 1), seperti peta dan grafik pasar.
      const factor = Math.exp(clamped * WHEEL_SENSITIVITY);
      flashZoom(factor);
      queueZoom(factor, ratioOf(event.clientX));
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [element, queuePan, queueZoom, ratioOf, plotWidth, flashZoom]);

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    drag.current = { moved: false, startX: event.clientX };
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinchDistance.current = Math.hypot(a.x - b.x, a.y - b.y);
    }
  };
  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const prev = pointers.current.get(event.pointerId);
    if (!prev) return;
    const next = { x: event.clientX, y: event.clientY };
    pointers.current.set(event.pointerId, next);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDistance.current > 0 && distance > 0) {
        const factor = pinchDistance.current / distance;
        flashZoom(factor);
        queueZoom(factor, ratioOf((a.x + b.x) / 2));
      }
      pinchDistance.current = distance;
      drag.current.moved = true;
      return;
    }
    if (pointers.current.size !== 1) return;
    if (!drag.current.moved && Math.abs(event.clientX - drag.current.startX) < DRAG_THRESHOLD_PX) return;
    if (!drag.current.moved) {
      drag.current.moved = true;
      setDragging(true);
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }
    const { view: v } = latest.current;
    queuePan((-(next.x - prev.x) / plotWidth()) * (v.toMs - v.fromMs));
  };
  const onPointerEnd = (event: PointerEvent<HTMLElement>) => {
    const wasTap = pointers.current.size === 1 && !drag.current.moved && event.type === "pointerup";
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinchDistance.current = 0;
    if (pointers.current.size === 0) setDragging(false);
    // Ketuk dua kali (mouse atau sentuh) menyetel ulang tampilan.
    if (wasTap) {
      const now = event.timeStamp;
      const prev = lastTap.current;
      if (now - prev.at < DOUBLE_TAP_MS && Math.hypot(event.clientX - prev.x, event.clientY - prev.y) < DOUBLE_TAP_PX) {
        lastTap.current = { at: 0, x: 0, y: 0 };
        reset();
      } else {
        lastTap.current = { at: now, x: event.clientX, y: event.clientY };
      }
    }
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const { view: v, boundsMemo: b } = latest.current;
    const span = v.toMs - v.fromMs;
    const handled = (() => {
      switch (event.key) {
        case "+":
        case "=":
          zoomNow(ZOOM_STEP);
          return true;
        case "-":
        case "_":
          zoomNow(1 / ZOOM_STEP);
          return true;
        case "ArrowLeft":
          panNow(-span * KEY_PAN_FRACTION);
          return true;
        case "ArrowRight":
          panNow(span * KEY_PAN_FRACTION);
          return true;
        case "Home":
          panNow(b.fromMs - v.fromMs);
          return true;
        case "End":
          panNow(b.toMs - v.toMs);
          return true;
        case "0":
          reset();
          return true;
        case "f":
        case "F":
          fit();
          return true;
        default:
          return false;
      }
    })();
    if (handled) event.preventDefault();
  };

  return {
    view,
    isZoomed: custom !== null,
    /** Live tetapi tampilan dibekukan di waktu lampau. */
    isDetached: live && custom !== null && !follow,
    backToLive,
    /** Sebarkan ke wadah plot. `touchAction: pan-y` menjaga geser vertikal tetap menggulir halaman. */
    bind: {
      ref: setElement,
      onPointerDown,
      onPointerMove,
      onPointerUp: onPointerEnd,
      onPointerCancel: onPointerEnd,
      onKeyDown,
      tabIndex: 0,
      style: {
        touchAction: "pan-y" as const,
        cursor: dragging ? "grabbing" : (zooming ?? "crosshair"),
      },
    },
  };
}
