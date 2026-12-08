"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatWibDateTime } from "../../../shared/time/datetime.ts";
import { AXIS_STEP_MS, axisTicks, formatAxisTick, formatTooltipLabel, toChartRows } from "../client/series";
import type { StreamTick } from "../hooks/useChamberStream";
import { useChartSeries } from "../hooks/useChartSeries";

export type TimeRange = "30s" | "1m" | "15m" | "1h" | "6h" | "24h";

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

const RANGE_DURATIONS: Record<TimeRange, number> = {
  "30s": 30 * 1000,
  "1m": 60 * 1000,
  "15m": 15 * 60 * 1000,
  "1h": 60 * 60 * 1000,
  "6h": 6 * 60 * 60 * 1000,
  "24h": 24 * 60 * 60 * 1000,
};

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
  // Tick sumbu X di jam bulat WIB, bukan di titik acak hasil pembagian Recharts.
  const { fromMs, toMs } = windowMs;
  const ticks = useMemo(() => axisTicks(fromMs, toMs, AXIS_STEP_MS[activeRange]), [fromMs, toMs, activeRange]);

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
          </span>
        </div>

        <div className="flex items-center gap-3">
          {/* Time range buttons */}
          <div className="flex items-center p-1 rounded-xl bg-black/25 border border-white/10 backdrop-blur-md">
            {(["30s", "1m", "15m", "1h", "6h", "24h"] as TimeRange[]).map(
              (r) => (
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
              ),
            )}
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
          <div className="flex items-center justify-center h-full text-white/50 font-mono text-sm">
            <div className="flex items-center gap-2">
              <svg
                className="animate-spin h-5 w-5 text-cyan-400"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8v8H4z"
                />
              </svg>
              <span>Memuat data deret waktu...</span>
            </div>
          </div>
        ) : error && rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-rose-300/80 font-mono text-xs gap-2 p-4 text-center">
            <svg
              className="w-8 h-8 text-rose-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
              />
            </svg>
            <span>{error}</span>
            <button
              onClick={retry}
              className="px-3 py-1 bg-white/10 hover:bg-white/20 rounded-lg text-white font-mono text-xs"
            >
              Coba Lagi
            </button>
          </div>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-white/40 font-mono text-sm gap-3 p-4 text-center">
            {pinnedWindow ? (
              <>
                <span>Tidak ada data sensor di jendela data terakhir ini.</span>
                <button
                  onClick={() => setPinned(null)}
                  className="px-3 py-1 bg-white/10 hover:bg-white/20 rounded-lg text-white font-mono text-xs"
                >
                  Kembali live
                </button>
              </>
            ) : lastMeasuredAt ? (
              <>
                <span>
                  Tidak ada data sensor pada rentang {activeRange}. Data
                  terakhir tercatat{" "}
                  {formatWibDateTime(new Date(lastMeasuredAt), true)}.
                </span>
                <button
                  onClick={pinToLastData}
                  className="px-3 py-1 min-h-[44px] bg-white/10 hover:bg-white/20 rounded-lg text-white font-mono text-xs"
                >
                  Tampilkan data terakhir
                </button>
              </>
            ) : (
              <span>Tidak ada data sensor pada rentang {activeRange}.</span>
            )}
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={rows}
              margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#ffffff15"
                vertical={false}
              />
              <XAxis
                dataKey="ts"
                type="number"
                scale="time"
                domain={[windowMs.fromMs, windowMs.toMs]}
                ticks={ticks}
                tickFormatter={(v: number) => formatAxisTick(v, rangeMs)}
                stroke="#ffffff60"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                dy={5}
                interval="preserveStartEnd"
                minTickGap={
                  activeRange === "30s" || activeRange === "1m" ? 30 : 5
                }
              />
              <YAxis
                stroke="#ffffff60"
                fontSize={11}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "rgba(15, 23, 42, 0.95)",
                  border: "1px solid rgba(255, 255, 255, 0.2)",
                  borderRadius: "12px",
                  fontFamily: "monospace",
                  fontSize: "12px",
                }}
                itemStyle={{ color: "#fff", fontWeight: "bold" }}
                labelFormatter={(v: unknown) => formatTooltipLabel(Number(v))}
                formatter={(val: unknown, name: unknown) => [
                  val !== null && val !== undefined && typeof val === "number"
                    ? `${val.toFixed(2)} raw`
                    : "-- (null)",
                  String(name ?? ""),
                ]}
              />
              <Legend
                verticalAlign="top"
                align="right"
                wrapperStyle={{
                  fontSize: "11px",
                  fontFamily: "monospace",
                  paddingBottom: "8px",
                }}
              />
              {/* CRITICAL: connectNulls={false} ensures null values create disconnected gaps */}
              <Line
                type="linear"
                dataKey="mq137"
                stroke="#38bdf8"
                strokeWidth={2.5}
                dot={false}
                activeDot={{ r: 5 }}
                name="MQ-137 (mentah)"
                connectNulls={false}
                isAnimationActive={false}
              />
              <Line
                type="linear"
                dataKey="mq136"
                stroke="#d8b4fe"
                strokeWidth={2.5}
                dot={false}
                activeDot={{ r: 5 }}
                name="MQ-136 (mentah)"
                connectNulls={false}
                isAnimationActive={false}
              />
              <Line
                type="linear"
                dataKey="mq4"
                stroke="#a78bfa"
                strokeWidth={2.5}
                dot={false}
                activeDot={{ r: 5 }}
                name="MQ-4 (mentah)"
                connectNulls={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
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
          -- berarti tidak ada data. Garis terputus berarti tidak ada kiriman
          alat.
        </p>
      )}
    </div>
  );
}
