"use client";

import type { ChamberContext } from "../../../shared/telemetry/context.ts";
import type { TimeWindow } from "../client/ranges";
import { buildCardViews, statusWindow, summaryState } from "../client/sensor-cards";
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
  /** /latest gagal dan belum ada data: tanpa perangkat kartu tidak bisa memilih ringkasan. */
  latestFailed?: boolean;
  /** Mengulang /latest; dipakai tombol coba lagi saat `latestFailed`. */
  retryLatest?: () => void;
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
  latestFailed = false,
  retryLatest,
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

  const waiting = chamberId === "";
  const rangeState = waiting && latestFailed
    ? "failed"
    : summaryState({
        hasData: rangeSummary.summary !== null,
        isLoading: waiting || rangeSummary.isLoading,
        error: rangeSummary.error,
      });
  // Galat pada ringkasan status membatalkan median lama: status yang basi tampil
  // yakin padahal tidak lagi benar. Poll berikutnya (2 dtk) memulihkannya.
  const statusState = summaryState(
    {
      hasData: statusSummary.summary !== null,
      isLoading: waiting || statusSummary.isLoading,
      error: statusSummary.error,
    },
    true,
  );
  const mq137Median30s =
    statusState === "ready" ? (statusSummary.summary?.mq137Median30s ?? null) : null;
  const views = buildCardViews({
    summary: rangeSummary.summary,
    rangeState,
    mq137Median30s,
    statusState,
    quality,
    context,
    windowEndMs: timeWindow.toMs,
  });

  return {
    /** Ringkasan rentang halaman; tile panel grafik memakai objek yang sama. */
    summary: rangeSummary.summary,
    views,
    mq137Median30s,
    rangeState,
    statusState,
    failed: rangeState === "failed",
    retry: waiting && retryLatest ? retryLatest : rangeSummary.retry,
  };
}

export type SensorCardsData = ReturnType<typeof useSensorCards>;
