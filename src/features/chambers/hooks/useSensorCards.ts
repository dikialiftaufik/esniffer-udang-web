"use client";

import type { ChamberContext } from "../../../shared/telemetry/context.ts";
import type { TimeWindow } from "../client/ranges";
import { buildCardViews, statusWindow } from "../client/sensor-cards";
import type { SeriesKey } from "../client/series";
import type { StreamTick } from "./useChamberStream";
import { useRangeSummary } from "./useRangeSummary";

interface UseSensorCardsArgs {
  /** Kosong = belum boleh mengambil (mis. perangkat dari /latest belum diketahui). */
  chamberId: string;
  /** Perangkat yang sama dengan nilai terakhir di halaman. */
  deviceId: string | null;
  /** Jendela tunggal halaman; kartu tidak menghitung jendela sendiri. */
  timeWindow: TimeWindow;
  streamTick: StreamTick | null;
  context: ChamberContext | null;
  /** Kualitas pembacaan terbaru per sensor (`latestQualities`). */
  quality: Record<SeriesKey, string | null>;
}

/**
 * Data lima kartu sensor. Dua ringkasan dengan nama berbeda:
 * - `rangeSummary`: jendela pilihan pengguna → nilai, perubahan, min, maks, rata-rata.
 * - `statusSummary`: 30 detik terakhir jendela → `mq137Median30s` untuk status.
 *   Terpisah karena ringkasan rentang panjang hanya diambil ulang tiap 1–5 menit,
 *   sedangkan status harus tetap segar.
 */
export function useSensorCards({
  chamberId,
  deviceId,
  timeWindow,
  streamTick,
  context,
  quality,
}: UseSensorCardsArgs) {
  const rangeSummary = useRangeSummary({
    chamberId,
    window: timeWindow,
    streamTick,
    deviceId,
  });
  const statusSummary = useRangeSummary({
    chamberId,
    window: statusWindow(timeWindow),
    streamTick: null,
    deviceId,
  });

  const mq137Median30s = statusSummary.summary?.mq137Median30s ?? null;
  const views = buildCardViews({
    summary: rangeSummary.summary,
    mq137Median30s,
    quality,
    context,
  });

  return {
    views,
    mq137Median30s,
    isLoading: rangeSummary.isLoading,
    error: rangeSummary.summary === null ? rangeSummary.error : null,
    retry: rangeSummary.retry,
  };
}
