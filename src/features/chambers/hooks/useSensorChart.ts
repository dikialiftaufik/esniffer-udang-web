"use client";

import { useEffect, useMemo, useState } from "react";
import type { Locale } from "../../../client/i18n/translate.ts";
import { sampleIntervalMs } from "../client/cadence";
import { chartNotice } from "../client/chart-notice";
import { pointCount } from "../client/chart-view";
import type { TimeWindow } from "../client/ranges";
import { analyzeChartRows, toChartRows, type SeriesKey } from "../client/series";
import type { StreamTick } from "./useChamberStream";
import { useChartSeries } from "./useChartSeries";

interface UseSensorChartArgs {
  /** Kosong = belum boleh mengambil. */
  chamberId: string;
  /** Perangkat ringkasan; deret grafik difilter ke perangkat yang sama. */
  deviceId: string | null;
  sensor: SeriesKey;
  /** Jendela tunggal halaman (`resolveWindow`). */
  timeWindow: TimeWindow;
  rangeMs: number;
  streamTick: StreamTick | null;
  /** Waktu ukur terakhir (ISO) untuk pesan "data terakhir tercatat". */
  lastMeasuredAt: string | null;
  /** Label rentang dan nama sensor untuk pesan state. */
  rangeText: string;
  sensorName: string;
  locale: Locale;
}

/**
 * Data grafik satu sensor di jendela halaman. Jendela live ("now") memakai
 * buffer live; jendela data terakhir dan riwayat dimuat sebagai jendela
 * tersemat, jadi grafik, tile, dan kartu membaca rentang waktu yang sama.
 * Lebar plot diukur untuk decimation M4; langkah bucket mengikuti jendela.
 */
export function useSensorChart({
  chamberId,
  deviceId,
  sensor,
  timeWindow,
  rangeMs,
  streamTick,
  lastMeasuredAt,
  rangeText,
  sensorName,
  locale,
}: UseSensorChartArgs) {
  const { fromMs, toMs, anchor } = timeWindow;
  const pinnedFrom = anchor === "now" ? null : new Date(fromMs).toISOString();
  const pinnedTo = anchor === "now" ? null : new Date(toMs).toISOString();
  const pinned = useMemo(
    () => (pinnedFrom && pinnedTo ? { from: pinnedFrom, to: pinnedTo } : null),
    [pinnedFrom, pinnedTo],
  );
  const series = useChartSeries({ chamberId, rangeMs, pinned, streamTick, deviceId });
  const { buffer, stepMs } = series;

  // Lebar plot (px) untuk decimation; 0 = belum terukur. Ref callback: wadah
  // grafik dilepas saat tampilan Tabel, jadi pengamat dipasang ulang tiap kembali.
  const [body, attachBody] = useState<HTMLDivElement | null>(null);
  const [plotWidthPx, setPlotWidthPx] = useState(0);
  useEffect(() => {
    const el = body;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const width = Math.floor(entries[0]?.contentRect.width ?? 0);
      setPlotWidthPx((prev) => (prev === width ? prev : width));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [body]);

  // Lebar 0 membuat semua titik jatuh ke satu kolom M4, jadi tunggu terukur.
  const rows = useMemo(
    () => (plotWidthPx > 0 ? toChartRows(buffer, { fromMs, toMs, plotWidthPx, stepMs }) : []),
    [buffer, fromMs, toMs, plotWidthPx, stepMs],
  );
  const analysis = useMemo(() => analyzeChartRows(rows), [rows]);
  const intervalMs = useMemo(() => sampleIntervalMs(buffer.ts, fromMs, toMs), [buffer, fromMs, toMs]);
  const count = useMemo(() => pointCount(buffer, sensor, fromMs, toMs), [buffer, sensor, fromMs, toMs]);

  const notice = chartNotice({
    hasRows: rows.length > 0,
    hasValues: analysis.counts[sensor] > 0,
    pinned: anchor === "pinned",
    lastMeasuredAt,
    rangeLabel: rangeText,
    sensor: sensorName,
    locale,
  });

  return {
    attachBody,
    plotWidthPx,
    rows,
    analysis,
    stepMs,
    intervalMs,
    count,
    notice,
    isLoading: series.isLoading,
    error: series.error,
    retry: series.retry,
  };
}

export type SensorChartData = ReturnType<typeof useSensorChart>;
