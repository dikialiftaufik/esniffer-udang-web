"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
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
}

/** MQ-137 penentu status, jadi sensor yang tampil pertama. */
const DEFAULT_SENSOR: SeriesKey = "mq137";

interface ParamsReader {
  get(name: string): string | null;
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
  const start = Date.parse(params.get("start") ?? "");
  const startMs = mode === "history" ? (Number.isFinite(start) ? start : anchorMs - rangeMs(range)) : null;
  return { range, sensor, view, mode, startMs };
}

/**
 * State dashboard yang tersimpan di query URL (`range, sensor, view, mode,
 * start`): tautan dan muat ulang mempertahankan tampilan. Parameter lain di URL
 * tidak disentuh.
 *
 * `startMs` terisi setiap kali mode riwayat aktif. Tanpa itu jendela riwayat
 * akan ikut bergeser bersama jam: masuk riwayat lewat `set` memakai awal yang
 * diberikan pemanggil atau "satu rentang sebelum sekarang"; URL riwayat tanpa
 * `start` memakai jangkar yang dibekukan saat halaman dibuka.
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
      if (next.mode === "live") next.startMs = null;
      else next.startMs ??= serverNowMs() - rangeMs(next.range);
      const params = new URLSearchParams(searchParams.toString());
      params.set("range", next.range);
      params.set("sensor", next.sensor);
      params.set("view", next.view);
      params.set("mode", next.mode);
      if (next.startMs !== null) params.set("start", new Date(next.startMs).toISOString());
      else params.delete("start");
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [state, searchParams, router, pathname],
  );

  return { ...state, set };
}
