"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import {
  clampViewport,
  fitTo,
  followViewport,
  isDoubleTap,
  isFull,
  keyCommand,
  panBy,
  wheelIntent,
  zoomAt,
  type Viewport,
} from "../client/chart-viewport";

/** Faktor lebar per tekan +/− (< 1 memperbesar). */
const ZOOM_STEP = 0.5;
/** Geser keyboard per tekan: seperlima lebar viewport. */
const KEY_PAN_FRACTION = 0.2;
/** Lama kursor zoom bertahan setelah roda/cubit berhenti. */
const ZOOM_CURSOR_MS = 400;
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
export function useChartViewport({ bounds, stepMs, live, resetKey, getExtent, insetLeft, insetRight }: UseChartViewportArgs) {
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
      const intent = wheelIntent(event);
      if (!intent) return;
      event.preventDefault();
      if (intent.kind === "pan") {
        const { view: v } = latest.current;
        queuePan((intent.px / plotWidth()) * (v.toMs - v.fromMs));
        return;
      }
      flashZoom(intent.factor);
      queueZoom(intent.factor, ratioOf(event.clientX));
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
      const tap = { at: event.timeStamp, x: event.clientX, y: event.clientY };
      if (isDoubleTap(lastTap.current, tap)) {
        lastTap.current = { at: 0, x: 0, y: 0 };
        reset();
      } else {
        lastTap.current = tap;
      }
    }
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const { view: v, boundsMemo: b, stepMs: s } = latest.current;
    const span = v.toMs - v.fromMs;
    const command = keyCommand(event.key);
    if (!command) return;
    event.preventDefault();
    if (command === "zoomIn") commit(zoomAt(v, b, 0.5, ZOOM_STEP, s));
    else if (command === "zoomOut") commit(zoomAt(v, b, 0.5, 1 / ZOOM_STEP, s));
    else if (command === "panLeft") commit(panBy(v, b, -span * KEY_PAN_FRACTION));
    else if (command === "panRight") commit(panBy(v, b, span * KEY_PAN_FRACTION));
    else if (command === "home") commit(panBy(v, b, b.fromMs - v.fromMs));
    else if (command === "end") commit(panBy(v, b, b.toMs - v.toMs));
    else if (command === "reset") reset();
    else fit();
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
      style: { touchAction: "pan-y" as const, cursor: dragging ? "grabbing" : (zooming ?? "crosshair") },
    },
  };
}
