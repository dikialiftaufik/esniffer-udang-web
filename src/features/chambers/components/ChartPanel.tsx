"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatSampleInterval, sampleIntervalMs } from "../client/cadence";
import {
  AXIS_STEP_MS,
  RANGE_DURATIONS,
  GAS_KEYS,
  TIME_RANGES,
  analyzeChartRows,
  axisTicks,
  formatTooltipLabel,
  toChartRows,
  type TimeRange,
} from "../client/series";
import { chartNotice } from "../client/chart-notice";
import type { StreamTick } from "../hooks/useChamberStream";
import { useChartSeries } from "../hooks/useChartSeries";
import ChartCanvas from "./ChartCanvas";
import { SERIES_LABELS } from "./GasSeriesLines";
import {
  ChartFetchError,
  ChartLoading,
  ChartNoticeView,
} from "./ChartStateViews";

export type { TimeRange };

interface ChartPanelProps {
  chamberId: string;
  /** Waktu ukur terakhir (ISO) dari endpoint latest. Null bila belum pernah ada data. */
  lastMeasuredAt?: string | null;
  /**
   * @deprecated Tidak lagi dipakai untuk indikator chart.
   * Indikator Live/Riwayat hanya ditentukan oleh jendela tersemat (pinned),
   * agar status tetap "Live" walau alat offline. Disimpan opsional supaya
   * pemanggil lama tidak rusak.
   */
  isStale?: boolean;
  /** Tick terbaru dari SSE 0,5 dtk; digabung ke buffer series selama live. */
  streamTick?: StreamTick | null;
}

export default function ChartPanel({
  chamberId,
  lastMeasuredAt = null,
  streamTick = null,
}: ChartPanelProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Legacy URL compatibility
  const resolvedChamberId =
    chamberId === "1" ? "CH-01" : chamberId === "2" ? "CH-02" : chamberId;

  // Sync time range with URL searchParams (?range=1h)
  const rangeParam = (searchParams.get("range") as TimeRange) || "1h";
  const activeRange: TimeRange = RANGE_DURATIONS[rangeParam]
    ? rangeParam
    : "1h";
  const rangeMs = RANGE_DURATIONS[activeRange];

  /**
   * Jendela data terakhir yang disematkan (mode riwayat): {chamberId, from, to}
   * ISO. Null = jendela live (sekarang minus durasi rentang). Menyimpan
   * chamberId agar sematan chamber lain tak pernah dipakai.
   */
  const [pinned, setPinned] = useState<{
    chamberId: string;
    from: string;
    to: string;
  } | null>(null);

  const pinnedWindow =
    pinned !== null && pinned.chamberId === resolvedChamberId ? pinned : null;

  const { buffer, windowMs, isLoading, error, retry } = useChartSeries({
    chamberId: resolvedChamberId,
    rangeMs,
    pinned: pinnedWindow
      ? { from: pinnedWindow.from, to: pinnedWindow.to }
      : null,
    streamTick,
  });

  // Lebar plot (px) untuk decimation; 0 = belum terukur.
  const chartBodyRef = useRef<HTMLDivElement | null>(null);
  const [plotWidthPx, setPlotWidthPx] = useState(0);
  useEffect(() => {
    const el = chartBodyRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const width = Math.floor(entries[0]?.contentRect.width ?? 0);
      setPlotWidthPx((prev) => (prev === width ? prev : width));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Baris grafik baru dihitung setelah lebar plot terukur (lebar 0 membuat
  // semua titik jatuh ke satu kolom M4).
  const rows = useMemo(
    () =>
      plotWidthPx > 0 ? toChartRows(buffer, { ...windowMs, plotWidthPx }) : [],
    [buffer, windowMs, plotWidthPx],
  );
  // Titik terisolasi + jumlah nilai nyata per seri: menentukan marker mana yang
  // wajib digambar dan seri mana yang tidak punya data pada jendela ini.
  const analysis = useMemo(() => analyzeChartRows(rows), [rows]);
  const missingSeries = GAS_KEYS.filter((key) => analysis.counts[key] === 0);
  // Tick sumbu X di jam bulat WIB, bukan di titik acak hasil pembagian Recharts.
  const { fromMs, toMs } = windowMs;
  const ticks = useMemo(
    () => axisTicks(fromMs, toMs, AXIS_STEP_MS[activeRange]),
    [fromMs, toMs, activeRange],
  );

  const notice = chartNotice({
    hasRows: rows.length > 0,
    hasValues: missingSeries.length < GAS_KEYS.length,
    pinned: pinnedWindow !== null,
    lastMeasuredAt,
    rangeLabel: activeRange,
    // Panel lama (tidak lagi dipasang di halaman; dihapus Task 13) tetap berbahasa Indonesia.
    sensor: "MQ-137, MQ-136, MQ-4",
    locale: "id",
  });

  // Waktu pembacaan terbaru (persepuluh detik) supaya cadence 0,5 dtk terlihat.
  const newestTickAt = streamTick?.measuredAt ?? lastMeasuredAt;
  const newestTickMs = newestTickAt ? Date.parse(newestTickAt) : Number.NaN;
  const newestTickLabel =
    !pinnedWindow && Number.isFinite(newestTickMs)
      ? formatTooltipLabel(newestTickMs)
      : null;

  // Kerapatan data sebenarnya pada jendela (median jarak antar-ts buffer):
  // alat yang mengirim tiap 1 dtk membuat tooltip juga melangkah 1 dtk, dan
  // angka ini yang menjelaskannya — bukan asumsi 0,5 dtk dari pihak grafik.
  const cadence = useMemo(
    () => sampleIntervalMs(buffer.ts, fromMs, toMs),
    [buffer, fromMs, toMs],
  );
  const cadenceLabel = formatSampleInterval(cadence, "id");

  const handleRangeChange = (newRange: TimeRange) => {
    if (newRange === activeRange) return;
    setPinned(null);
    const params = new URLSearchParams(searchParams.toString());
    params.set("range", newRange);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  /** Sematkan jendela yang berakhir di data terakhir (dipakai tombol "data terakhir"). */
  const pinToLastData = () => {
    if (!lastMeasuredAt) return;
    const end = new Date(lastMeasuredAt).getTime();
    const from = new Date(end - rangeMs).toISOString();
    setPinned({ chamberId: resolvedChamberId, from, to: lastMeasuredAt });
  };

  // Alat kembali online selagi jendela tersemat: tick lebih baru dari
  // jendela berarti data live mengalir lagi, lepas pin agar status
  // kembali Live sendiri tanpa perlu tombol.
  if (pinnedWindow && streamTick && streamTick.measuredAt > pinnedWindow.to) {
    setPinned(null);
  }

  return (
    <div className="md:col-span-2 bg-white/10 backdrop-blur-lg border border-white/20 rounded-2xl flex flex-col shadow-[0_8px_32px_0_rgba(0,0,0,0.3)] p-6">
      {/* Header and Controls */}
      <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
        <div>
          <h2 className="text-lg font-black text-white/90 uppercase tracking-wider drop-shadow-md">
            Pergerakan Sensor Gas Aktif
          </h2>
          <span className="text-[10px] font-mono text-white/60 tracking-wider">
            Nilai sensor gas mentah (ADC): MQ-137, MQ-136, MQ-4 · Waktu WIB ·
            Resolusi 0,5 dtk
            {cadenceLabel ? ` · data tiap ±${cadenceLabel}` : ""}
            {newestTickLabel ? ` · tik ${newestTickLabel}` : ""}
          </span>
        </div>

        <div className="flex items-center gap-3">
          {/* Time range buttons */}
          <div className="flex items-center p-1 rounded-xl bg-black/25 border border-white/10 backdrop-blur-md">
            {TIME_RANGES.map((r) => (
              <button
                key={r}
                onClick={() => handleRangeChange(r)}
                className={`px-2.5 py-1 min-h-[44px] rounded-lg text-xs font-mono font-bold transition-all ${
                  activeRange === r
                    ? "bg-cyan-500/30 text-cyan-200 border border-cyan-400/40 shadow-sm"
                    : "text-white/50 hover:text-white"
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          {/* Live / Riwayat Indicator: hanya mode jendela (pinned) yang tampil Riwayat.
              Status Live (cyan, berdenyut) tetap tampil walau alat offline. */}
          {pinnedWindow ? (
            <div className="flex items-center gap-1.5 pl-1">
              <span className="flex h-2.5 w-2.5 relative">
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-400"></span>
              </span>
              <span className="text-[10px] font-mono text-amber-300 font-bold uppercase tracking-widest">
                Riwayat
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 pl-1">
              <span className="flex h-2.5 w-2.5 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-cyan-500"></span>
              </span>
              <span className="text-[10px] font-mono text-cyan-300 font-bold uppercase tracking-widest">
                Live
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Chart Body — layar sempit dapat sedikit tinggi ekstra agar tetap terbaca */}
      <div
        ref={chartBodyRef}
        className="flex-1 w-full min-h-[320px] sm:min-h-[220px]"
      >
        {(isLoading || plotWidthPx <= 0) && rows.length === 0 ? (
          <ChartLoading />
        ) : error && rows.length === 0 ? (
          <ChartFetchError onRetry={retry} />
        ) : notice ? (
          <ChartNoticeView
            notice={notice}
            onPinLast={pinToLastData}
            onUnpin={() => setPinned(null)}
          />
        ) : (
          <ChartCanvas
            rows={rows}
            analysis={analysis}
            windowMs={windowMs}
            ticks={ticks}
            activeRange={activeRange}
            rangeMs={rangeMs}
          />
        )}
      </div>

      {/* Footer: legenda baca + bar mode riwayat */}
      {pinnedWindow ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-500/10 border border-amber-500/30 px-3 py-2">
          <span className="text-[11px] font-mono text-amber-200">
            Jendela data terakhir (bukan live).
          </span>
          <button
            onClick={() => setPinned(null)}
            className="px-3 py-1 bg-white/10 hover:bg-white/20 rounded-lg text-white font-mono text-xs"
          >
            Kembali live
          </button>
        </div>
      ) : (
        <p className="mt-3 text-[10px] font-mono text-white/40">
          {notice === null && missingSeries.length > 0
            ? `Tanpa data pada rentang ${activeRange}: ${missingSeries
                .map((key) => SERIES_LABELS[key])
                .join(", ")}. `
            : ""}
          -- berarti tidak ada data. Garis terputus berarti tidak ada kiriman
          alat; titik tunggal berarti alat hanya mengirim satu pembacaan di
          sekitar waktu itu. Arahkan kursor atau Tab ke grafik untuk nilai tiap
          sensor.
        </p>
      )}
    </div>
  );
}
