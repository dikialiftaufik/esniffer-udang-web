"use client";

import { Line } from "recharts";
import { GAS_COLORS } from "../client/sensor-colors";
import type { ChartRowAnalysis, SeriesKey } from "../client/series";

interface GasSeries {
  key: SeriesKey;
  label: string;
  /** Warna garis/ikon dari identitas sensor (design system §5.2). */
  stroke: string;
}

export const GAS_SERIES: readonly GasSeries[] = [
  { key: "mq137", label: "MQ-137 · NH₃", stroke: GAS_COLORS.mq137.line },
  { key: "mq136", label: "MQ-136 · H₂S", stroke: GAS_COLORS.mq136.line },
  { key: "mq4", label: "MQ-4 · Metana (CH₄)", stroke: GAS_COLORS.mq4.line },
];

/** Label singkat seri untuk catatan kaki, kunci per `SeriesKey`. */
export const SERIES_LABELS: Record<SeriesKey, string> = {
  mq137: "MQ-137",
  mq136: "MQ-136",
  mq4: "MQ-4",
};

/**
 * Marker hanya untuk pembacaan tunggal. Recharts tidak menggambar segmen bila
 * kedua tetangga sebuah titik null (garis putus = alat tidak mengirim), jadi
 * alat yang mengirim jarang akan tampak seperti grafik kosong tanpa marker ini.
 * Titik yang tersambung tetap tanpa dot agar data rapat tidak jadi titik-titik.
 */
function isolatedDot(isolated: Set<number>, stroke: string) {
  return function IsolatedDot(props: {
    cx?: number;
    cy?: number;
    payload?: unknown;
  }) {
    if (typeof props.cx !== "number" || typeof props.cy !== "number") return null;
    const ts = (props.payload as { ts?: number } | undefined)?.ts;
    if (ts === undefined || !isolated.has(ts)) return null;
    return (
      <circle
        cx={props.cx}
        cy={props.cy}
        r={3.5}
        fill={stroke}
        stroke="#0f172a"
        strokeWidth={1.5}
      />
    );
  };
}

interface GasSeriesLinesProps {
  /** Hasil `analyzeChartRows` atas baris yang sedang digambar. */
  analysis: ChartRowAnalysis;
}

/** Tiga seri gas mentah (MQ-137, MQ-136, MQ-4) untuk `<LineChart>`. */
export default function GasSeriesLines({ analysis }: GasSeriesLinesProps) {
  return (
    <>
      {GAS_SERIES.map((series) => (
        <Line
          key={series.key}
          type="linear"
          dataKey={series.key}
          stroke={series.stroke}
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          dot={isolatedDot(analysis.isolated[series.key], series.stroke)}
          // Penanda saat hover: cincin warna sensor dengan isi permukaan gelap,
          // sesuai pola penanda grafik pada design system.
          activeDot={{
            r: 5,
            stroke: series.stroke,
            strokeWidth: 2.5,
            fill: "#0f172a",
          }}
          name={series.label}
          connectNulls={false}
          isAnimationActive={false}
        />
      ))}
    </>
  );
}
