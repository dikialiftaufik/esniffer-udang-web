"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Locale } from "../../../client/i18n/translate.ts";
import { sampleIntervalMs } from "../client/cadence";
import { chartNotice } from "../client/chart-notice";
import { futureHeadroomMs } from "../client/chart-type";
import { chartInsets, pointCount, rowCount } from "../client/chart-view";
import type { TimeWindow } from "../client/ranges";
import { toSensorPoints } from "../client/sensor-series";
import type { SeriesKey } from "../client/series";
import type { StreamTick } from "./useChamberStream";
import { useChartSeries } from "./useChartSeries";
import { useChartViewport } from "./useChartViewport";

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
 * Titik grafik hanya milik sensor terpilih dan hanya untuk viewport (zoom/geser).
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

  const insets = chartInsets(plotWidthPx);

  // Rentang waktu data sensor terpilih, dibaca hanya saat "Sesuaikan ke data".
  const latestData = useRef({ buffer, sensor, fromMs, toMs });
  useEffect(() => {
    latestData.current = { buffer, sensor, fromMs, toMs };
  });
  const getExtent = useCallback(() => {
    const { buffer: b, sensor: key, fromMs: from, toMs: to } = latestData.current;
    let first: number | null = null;
    let last: number | null = null;
    for (let i = 0; i < b.ts.length; i++) {
      if (b.ts[i] < from || b.ts[i] > to || b[key][i] === null) continue;
      if (first === null) first = b.ts[i];
      last = b.ts[i];
    }
    return first === null || last === null ? null : { firstTs: first, lastTs: last };
  }, []);

  // Ruang kosong di kanan ujung jendela: tampak jelas di mana data berakhir dan
  // tempat nilai berikutnya muncul; pada live terisi seiring data masuk.
  const headroomMs = futureHeadroomMs({ spanMs: toMs - fromMs, stepMs });
  const viewport = useChartViewport({
    bounds: { fromMs, toMs: toMs + headroomMs },
    stepMs,
    live: anchor === "now",
    resetKey: `${sensor}|${anchor}|${rangeMs}|${pinnedFrom ?? ""}`,
    getExtent,
    insetLeft: insets.insetLeft,
    insetRight: insets.insetRight,
  });
  const { view } = viewport;

  // Lebar 0 membuat semua titik jatuh ke satu kolom M4, jadi tunggu terukur.
  const innerWidthPx = Math.max(plotWidthPx - insets.insetLeft - insets.insetRight, 1);
  const points = useMemo(
    () =>
      plotWidthPx > 0
        ? toSensorPoints(buffer, sensor, { fromMs: view.fromMs, toMs: view.toMs, plotWidthPx: innerWidthPx, stepMs })
        : [],
    [buffer, sensor, view.fromMs, view.toMs, plotWidthPx, innerWidthPx, stepMs],
  );
  const intervalMs = useMemo(() => sampleIntervalMs(buffer.ts, fromMs, toMs), [buffer, fromMs, toMs]);
  const count = useMemo(() => pointCount(buffer, sensor, fromMs, toMs), [buffer, sensor, fromMs, toMs]);
  // Pesan kosong dinilai pada jendela penuh, bukan viewport: memperbesar ke
  // celah tidak boleh menyembunyikan grafik.
  const windowRows = useMemo(() => rowCount(buffer, fromMs, toMs), [buffer, fromMs, toMs]);

  const notice = chartNotice({
    hasRows: windowRows > 0,
    hasValues: count > 0,
    pinned: anchor === "pinned",
    lastMeasuredAt,
    rangeLabel: rangeText,
    sensor: sensorName,
    locale,
  });

  return {
    attachBody,
    plotWidthPx,
    insets,
    /** Batas "sekarang"; di kanannya ruang kosong yang akan terisi. */
    nowMs: toMs,
    headroomMs,
    points,
    buffer,
    viewport,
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
