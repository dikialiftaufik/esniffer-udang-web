"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useI18n } from "../../client/i18n/I18nProvider";
import { clampPan, clampZoom, MAX_ZOOM, MIN_ZOOM, ZOOM_STEP } from "../../client/photo-zoom.ts";
import { Icon } from "../shell/dashboard/icons";
import { BUTTON_ICON, CONTROL_ICON } from "./controls";

const PAN_STEP = 40;
const FIT = { zoom: MIN_ZOOM, x: 0, y: 0 };

/**
 * Pratinjau foto dalam `<dialog>` modal yang mengikuti ukuran foto dan tidak
 * pernah menutup seluruh layar: zoom lewat tombol, roda tetikus,
 * klik ganda, atau tombol +/−/0; saat diperbesar foto digeser dengan seret atau
 * tombol panah. Perubahan hanya `transform`, jadi tetap halus.
 */
export default function PhotoViewer({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const { t } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const [view, setView] = useState(FIT);
  const [dragging, setDragging] = useState(false);
  const last = useRef({ x: 0, y: 0 });

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  const move = (zoom: number, x: number, y: number) => {
    const next = clampZoom(zoom);
    const image = imageRef.current;
    const frame = frameRef.current;
    setView({
      zoom: next,
      x: clampPan(x, next, image?.offsetWidth ?? 0, frame?.clientWidth ?? 0),
      y: clampPan(y, next, image?.offsetHeight ?? 0, frame?.clientHeight ?? 0),
    });
  };
  const zoomBy = (delta: number) => move(view.zoom + delta, view.x, view.y);

  const onKeyDown = (e: KeyboardEvent) => {
    const pan: Record<string, [number, number]> = {
      ArrowLeft: [PAN_STEP, 0],
      ArrowRight: [-PAN_STEP, 0],
      ArrowUp: [0, PAN_STEP],
      ArrowDown: [0, -PAN_STEP],
    };
    if (e.key === "+" || e.key === "=") zoomBy(ZOOM_STEP);
    else if (e.key === "-") zoomBy(-ZOOM_STEP);
    else if (e.key === "0") setView(FIT);
    else if (pan[e.key]) move(view.zoom, view.x + pan[e.key][0], view.y + pan[e.key][1]);
    else return;
    e.preventDefault();
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (view.zoom === MIN_ZOOM) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    last.current = { x: e.clientX, y: e.clientY };
    setDragging(true);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!dragging) return;
    move(view.zoom, view.x + e.clientX - last.current.x, view.y + e.clientY - last.current.y);
    last.current = { x: e.clientX, y: e.clientY };
  };

  return (
    /* `v2 contents`: token tersedia di halaman lama. Peristiwa ditahan agar tidak
       ikut menutup modal yang menaungi pemicunya. */
    <div className="v2 contents" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <dialog
        ref={dialogRef}
        aria-label={alt}
        onClose={onClose}
        onClick={(e) => e.target === e.currentTarget && dialogRef.current?.close()}
        onKeyDown={onKeyDown}
        className="m-auto box-border max-h-[80dvh] w-[calc(100vw-32px)] max-w-3xl overflow-hidden rounded-2xl border border-[var(--menubd)] bg-[var(--menu)] p-0 text-[var(--tx)] backdrop:bg-black/70"
      >
        <div className="flex items-center justify-between gap-2 border-b border-[var(--bd)] p-2">
          <div className="flex items-center gap-2">
            <button type="button" className={BUTTON_ICON} onClick={() => zoomBy(-ZOOM_STEP)} disabled={view.zoom === MIN_ZOOM} aria-label={t("viewer.zoomOut")} title={t("viewer.zoomOut")}>
              <Icon name="zoomOut" size={CONTROL_ICON} />
            </button>
            <button type="button" className={`${BUTTON_ICON} v2-mono w-16 text-sm`} onClick={() => setView(FIT)} aria-label={t("viewer.reset")} title={t("viewer.reset")}>
              {Math.round(view.zoom * 100)}%
            </button>
            <button type="button" className={BUTTON_ICON} onClick={() => zoomBy(ZOOM_STEP)} disabled={view.zoom === MAX_ZOOM} aria-label={t("viewer.zoomIn")} title={t("viewer.zoomIn")}>
              <Icon name="zoomIn" size={CONTROL_ICON} />
            </button>
          </div>
          <button type="button" className={BUTTON_ICON} onClick={() => dialogRef.current?.close()} aria-label={t("viewer.close")} title={t("viewer.close")}>
            <Icon name="close" size={CONTROL_ICON} />
          </button>
        </div>
        <div
          ref={frameRef}
          onWheel={(e) => zoomBy(e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP)}
          onDoubleClick={() => (view.zoom === MIN_ZOOM ? move(2, 0, 0) : setView(FIT))}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={() => setDragging(false)}
          onPointerCancel={() => setDragging(false)}
          className={`flex min-h-60 touch-none select-none items-center justify-center overflow-hidden ${
            view.zoom === MIN_ZOOM ? "cursor-zoom-in" : dragging ? "cursor-grabbing" : "cursor-grab"
          }`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={imageRef}
            src={src}
            alt={alt}
            draggable={false}
            style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}
            className={`max-h-[60dvh] max-w-full object-contain ${dragging ? "" : "motion-safe:transition-transform motion-safe:duration-200"}`}
          />
        </div>
      </dialog>
    </div>
  );
}
