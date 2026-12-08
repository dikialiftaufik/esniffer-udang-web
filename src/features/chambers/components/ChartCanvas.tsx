"use client";

import {
  CartesianGrid,
  Legend,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { GAS_COLORS } from "../client/sensor-colors";
import {
  SERIES_KEYS,
  formatAxisTick,
  type ChartRow,
  type ChartRowAnalysis,
  type TimeRange,
} from "../client/series";
import ChartTooltip from "./ChartTooltip";
import GasSeriesLines from "./GasSeriesLines";

export interface ChartCanvasProps {
  rows: ChartRow[];
  analysis: ChartRowAnalysis;
  windowMs: { fromMs: number; toMs: number };
  /** Tick sumbu X di jam bulat WIB. */
  ticks: number[];
  activeRange: TimeRange;
  rangeMs: number;
}

/**
 * Kanvas grafik: sumbu, grid, tooltip, legenda, dan tiga seri gas. Pemilihan
 * data/state (muat, kosong, error) tetap di ChartPanel.
 */
export default function ChartCanvas({
  rows,
  analysis,
  windowMs,
  ticks,
  activeRange,
  rangeMs,
}: ChartCanvasProps) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart
        data={rows}
        margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
        // Navigasi keyboard (panah kiri/kanan + fokus) untuk tooltip data.
        accessibilityLayer
      >
        <CartesianGrid strokeDasharray="3 3" stroke="#ffffff15" vertical={false} />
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
          minTickGap={activeRange === "30s" || activeRange === "1m" ? 30 : 5}
        />
        <YAxis
          stroke="#ffffff60"
          fontSize={11}
          tickLine={false}
          axisLine={false}
        />
        <Tooltip
          content={<ChartTooltip />}
          cursor={{ stroke: "#E8EEF6", strokeOpacity: 0.35, strokeDasharray: "3 3" }}
        />
        <Legend
          verticalAlign="top"
          align="right"
          wrapperStyle={{
            fontSize: "11px",
            fontFamily: "monospace",
            paddingBottom: "8px",
          }}
          formatter={(value: unknown, _name: unknown, item: unknown) => {
            const key = (item as { dataKey?: string } | undefined)?.dataKey;
            const hasData =
              key === undefined ||
              !SERIES_KEYS.includes(key as (typeof SERIES_KEYS)[number]) ||
              analysis.counts[key as (typeof SERIES_KEYS)[number]] > 0;
            const textColor =
              key !== undefined && key in GAS_COLORS
                ? GAS_COLORS[key as keyof typeof GAS_COLORS].text
                : undefined;
            return (
              <span
                style={{
                  opacity: hasData ? 1 : 0.45,
                  color: textColor,
                }}
                title={
                  hasData
                    ? undefined
                    : "Seri ini tidak punya nilai pada rentang waktu ini"
                }
              >
                {String(value ?? "")}
                {hasData ? "" : " · tanpa data"}
              </span>
            );
          }}
        />
        <GasSeriesLines analysis={analysis} />
      </LineChart>
    </ResponsiveContainer>
  );
}
