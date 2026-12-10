"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { serverNowMs } from "../../../client/client-clock";
import { parseRange, rangeMs, type RangeKey } from "../client/ranges";
import { SERIES_KEYS, type SeriesKey } from "../client/series";

export type DashboardView = "chart" | "table";
export type DashboardMode = "live" | "history";

export interface DashboardState {
  range: RangeKey;
  /** Sensor yang tampil di grafik dan tabel. */
  sensor: SeriesKey;
  view: DashboardView;
  mode: DashboardMode;
  /** Awal jendela riwayat (epoch ms); selalu terisi di mode riwayat, null saat live. */
  startMs: number | null;
  /**
   * Akhir rentang khusus dari pemilih tanggal (epoch ms), hanya di mode riwayat.
   * Null = jendela riwayat sepanjang `range` dari `startMs`.
   */
  endMs: number | null;
}

/** Panjang jendela: rentang khusus riwayat bila ada, selain itu `range`. */
export function spanOf(state: Pick<DashboardState, "mode" | "range" | "startMs" | "endMs">): number {
  if (state.mode === "history" && state.startMs !== null && state.endMs !== null)
    return state.endMs - state.startMs;
  return rangeMs(state.range);
}

/** MQ-137 penentu status, jadi sensor yang tampil pertama. */
const DEFAULT_SENSOR: SeriesKey = "mq137";

interface ParamsReader {
  get(name: string): string | null;
}

/** `start` dari URL: ISO (yang ditulis halaman) atau epoch ms; selain itu null. */
function parseStartParam(raw: string | null): number | null {
  if (!raw) return null;
  const ms = /^\d+$/.test(raw) ? Number(raw) : Date.parse(raw);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * State dari query URL; nilai tak dikenal jatuh ke bawaan. `anchorMs` mengisi
 * awal jendela bila URL riwayat tidak membawa `start` yang sah.
 */
function readState(params: ParamsReader, anchorMs: number): DashboardState {
  const range = parseRange(params.get("range"));
  const sensor = SERIES_KEYS.find((key) => key === params.get("sensor")) ?? DEFAULT_SENSOR;
  const view = params.get("view") === "table" ? "table" : "chart";
  const mode = params.get("mode") === "history" ? "history" : "live";
  const start = parseStartParam(params.get("start"));
  const startMs = mode === "history" ? (start ?? anchorMs - rangeMs(range)) : null;
  const end = parseStartParam(params.get("end"));
  const endMs = startMs !== null && end !== null && end > startMs ? end : null;
  return { range, sensor, view, mode, startMs, endMs };
}

/**
 * State dashboard yang tersimpan di query URL (`range, sensor, view, mode,
 * start, end`): tautan dan muat ulang mempertahankan tampilan. Parameter lain di URL
 * tidak disentuh.
 *
 * `startMs` terisi setiap kali mode riwayat aktif. Tanpa itu jendela riwayat
 * akan ikut bergeser bersama jam: masuk riwayat lewat `set` memakai awal yang
 * diberikan pemanggil atau "satu rentang sebelum sekarang"; URL riwayat tanpa
 * `start` memakai jangkar yang dibekukan saat halaman dibuka, lalu jangkar itu
 * ditulis ke URL (sekali, setelah mount) supaya muat ulang dan tautan menunjuk
 * jendela yang sama.
 *
 * Jangkar berasal dari jam, jadi nilainya di server dan di browser berbeda:
 * teks yang diturunkan darinya baru boleh ditulis setelah hidrasi (`useHydrated`).
 */
export function useDashboardState() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [anchorMs] = useState(() => serverNowMs());

  const state = useMemo(() => readState(searchParams, anchorMs), [searchParams, anchorMs]);

  const set = useCallback(
    (patch: Partial<DashboardState>) => {
      const next: DashboardState = { ...state, ...patch };
      // Memilih rentang dari daftar menggantikan rentang khusus.
      if ("range" in patch && !("endMs" in patch)) next.endMs = null;
      if (next.mode === "live") {
        next.startMs = null;
        next.endMs = null;
      } else next.startMs ??= serverNowMs() - rangeMs(next.range);
      const params = new URLSearchParams(searchParams.toString());
      params.set("range", next.range);
      params.set("sensor", next.sensor);
      params.set("view", next.view);
      params.set("mode", next.mode);
      if (next.startMs !== null) params.set("start", new Date(next.startMs).toISOString());
      else params.delete("start");
      if (next.endMs !== null) params.set("end", new Date(next.endMs).toISOString());
      else params.delete("end");
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [state, searchParams, router, pathname],
  );

  // URL riwayat tanpa `start` yang sah → tulis jangkar yang sedang dipakai.
  const needsStart = state.mode === "history" && parseStartParam(searchParams.get("start")) === null;
  useEffect(() => {
    if (needsStart) set({});
  }, [needsStart, set]);

  return { ...state, set };
}
