"use client";

import type { TimeWindow } from "../client/ranges";
import { buildCardViews, summaryState } from "../client/sensor-cards";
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
  /** Kualitas pembacaan terbaru per sensor (`latestQualities`). */
  quality: Record<SeriesKey, string | null>;
  /** /latest gagal dan belum ada data: tanpa perangkat kartu tidak bisa memilih ringkasan. */
  latestFailed?: boolean;
  /** Mengulang /latest; dipakai tombol coba lagi saat `latestFailed`. */
  retryLatest?: () => void;
}

/** Data lima kartu sensor dari ringkasan rentang jendela pilihan pengguna: nilai, perubahan, min, maks, rata-rata. */
export function useSensorCards({
  chamberId,
  deviceId,
  timeWindow,
  streamTick,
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

  const waiting = chamberId === "";
  const rangeState = waiting && latestFailed
    ? "failed"
    : summaryState({
        hasData: rangeSummary.summary !== null,
        isLoading: waiting || rangeSummary.isLoading,
        error: rangeSummary.error,
      });
  const views = buildCardViews({
    summary: rangeSummary.summary,
    rangeState,
    quality,
  });

  return {
    /** Ringkasan rentang halaman; tile panel grafik memakai objek yang sama. */
    summary: rangeSummary.summary,
    views,
    rangeState,
    failed: rangeState === "failed",
    retry: waiting && retryLatest ? retryLatest : rangeSummary.retry,
  };
}

export type SensorCardsData = ReturnType<typeof useSensorCards>;
