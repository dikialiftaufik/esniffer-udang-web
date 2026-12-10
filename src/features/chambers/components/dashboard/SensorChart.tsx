"use client";

import {
  Area,
  CartesianGrid,
  ComposedChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { formatNumber } from "../../../../client/i18n/format";
import type { MetricSummary, Point } from "../../../../shared/telemetry/summary.ts";
import { seriesExtent, xTicks, yAxis, type XTick } from "../../client/chart-view";
import type { SeriesKey } from "../../client/series";
import type { SensorChartData } from "../../hooks/useSensorChart";
import { ChartFetchError, ChartLoading, ChartNoticeView } from "../ChartStateViews";
import ChartGapsInfo from "./ChartGapsInfo";
import SensorTooltip from "./SensorTooltip";

export interface SensorChartProps {
  chart: Omit<SensorChartData, "attachBody">;
  /** Ref callback wadah plot (lebar untuk decimation). */
  attachBody: (element: HTMLDivElement | null) => void;
  sensor: SeriesKey;
  fromMs: number;
  toMs: number;
  /** Ringkasan sensor terpilih: Min/Maks/Terakhir dan rata-rata (sama dengan tile). */
  metric: MetricSummary | null;
  decimals: number;
  /** Legenda seri, mis. "MQ-4 (ADC)". */
  legendName: string;
  /** Ringkasan angka untuk pembaca layar. */
  ariaLabel: string;
  xTitle: string;
  yTitle: string;
  onPinLast: () => void;
  onUnpin: () => void;
}

// Atas 24 px: label Maks (24 px + jarak 12 px di atas titik) muat di atas plot,
// karena yAxis menjaga titik ekstrem ≥ 10 % tinggi plot dari tepi.
const MARGIN = { top: 24, right: 24, left: 8, bottom: 4 };
const Y_AXIS_WIDTH = 84;
const MARKER_SLACK_MS = 2_000;

type Place = "above" | "below" | "left";

/** Label berbingkai untuk titik Maks/Min/Terakhir; dijepit agar tetap di dalam plot. */
function MarkerLabel({
  viewBox,
  text,
  place,
  bounds,
}: {
  viewBox?: { x?: number; y?: number; width?: number; height?: number };
  text: string;
  place: Place;
  bounds: [number, number];
}) {
  if (!viewBox) return null;
  const cx = (viewBox.x ?? 0) + (viewBox.width ?? 0) / 2;
  const cy = (viewBox.y ?? 0) + (viewBox.height ?? 0) / 2;
  // Lebar dibulatkan ke kelipatan 2 px agar tepi kotak tidak jatuh di setengah piksel.
  const width = Math.ceil((text.length * 7.4 + 18) / 2) * 2;
  const height = 24;
  const rawX = place === "left" ? cx - width - 12 : cx - width / 2;
  const x = Math.max(bounds[0], Math.min(rawX, bounds[1] - width));
  const rawY = place === "above" ? cy - height - 12 : place === "below" ? cy + 12 : cy - height / 2;
  // Jaring pengaman: tepi atas kotak (termasuk garis 1 px) tidak pernah keluar dari SVG.
  const y = Math.max(1, rawY);
  return (
    <g pointerEvents="none">
      <rect x={x} y={y} width={width} height={height} rx={6} fill="var(--nav)" stroke="var(--c)" />
      <text
        x={x + width / 2}
        y={y + height / 2}
        dominantBaseline="central"
        textAnchor="middle"
        fill="var(--tx)"
        fontSize={12}
        fontWeight={600}
      >
        {text}
      </text>
    </g>
  );
}

/** Tick X dua baris: jam, lalu tanggal pada tick pertama dan saat hari berganti. */
function XTickLabel({
  x,
  y,
  payload,
  labels,
}: {
  x?: number;
  y?: number;
  payload?: { value?: number };
  labels: Map<number, XTick>;
}) {
  const tick = labels.get(Number(payload?.value));
  if (!tick) return null;
  return (
    <g transform={`translate(${x ?? 0},${y ?? 0})`}>
      <text textAnchor="middle" fill="var(--mu)" fontSize={12}>
        <tspan x={0} dy={14}>
          {tick.time}
        </tspan>
        {tick.date && (
          <tspan x={0} dy={16} fontWeight={600} fill="var(--lab)">
            {tick.date}
          </tspan>
        )}
      </text>
    </g>
  );
}

/** Grafik Recharts satu sensor: area, garis rata-rata, penanda berlabel, tooltip lima sensor. */
export default function SensorChart({
  chart,
  attachBody,
  sensor,
  fromMs,
  toMs,
  metric,
  decimals,
  legendName,
  ariaLabel,
  xTitle,
  yTitle,
  onPinLast,
  onUnpin,
}: SensorChartProps) {
  const { t, locale } = useI18n();

  // Tick SSE bisa sedikit mendahului jam halaman (diperbarui tiap detik):
  // penanda sejauh itu dijepit ke tepi jendela agar tidak berkedip hilang.
  const marker = (point: Point | null | undefined) => {
    const ts = point ? Date.parse(point.at) : Number.NaN;
    if (!point || !(ts >= fromMs - MARKER_SLACK_MS && ts <= toMs + MARKER_SLACK_MS)) return null;
    return { ts: Math.min(Math.max(ts, fromMs), toMs), value: point.value };
  };
  const max = marker(metric?.max);
  const min = marker(metric?.min);
  const last = marker(metric?.last);
  const avg = metric?.avg ?? null;
  const axis = yAxis([
    ...seriesExtent(chart.rows, sensor),
    ...(metric?.min ? [metric.min.value] : []),
    ...(metric?.max ? [metric.max.value] : []),
  ]);
  const ticks = xTicks(fromMs, toMs, locale);
  const tickLabels = new Map(ticks.map((tick) => [tick.ts, tick]));
  const bounds: [number, number] = [MARGIN.left + Y_AXIS_WIDTH, chart.plotWidthPx - MARGIN.right];
  const fmt = (value: number) => formatNumber(locale, value, decimals);
  const isolated = chart.analysis.isolated[sensor];

  const body =
    (chart.isLoading || chart.plotWidthPx <= 0) && chart.rows.length === 0 ? (
      <ChartLoading />
    ) : chart.error && chart.rows.length === 0 ? (
      <ChartFetchError onRetry={chart.retry} />
    ) : chart.notice || !axis ? (
      chart.notice && <ChartNoticeView notice={chart.notice} onPinLast={onPinLast} onUnpin={onUnpin} />
    ) : (
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={chart.rows} margin={MARGIN} accessibilityLayer>
          <CartesianGrid stroke="var(--bd)" vertical={false} />
          <CartesianGrid stroke="var(--bd)" horizontal={false} strokeDasharray="2 6" strokeOpacity={0.55} />
          <XAxis
            dataKey="ts"
            type="number"
            scale="time"
            domain={[fromMs, toMs]}
            ticks={ticks.map((tick) => tick.ts)}
            tick={<XTickLabel labels={tickLabels} />}
            interval="preserveStartEnd"
            minTickGap={12}
            height={44}
            tickLine={false}
            axisLine={{ stroke: "var(--axis)", strokeWidth: 2 }}
          />
          <YAxis
            type="number"
            domain={axis.domain}
            ticks={axis.ticks}
            allowDataOverflow={false}
            width={Y_AXIS_WIDTH}
            tickFormatter={(value: number) => formatNumber(locale, value, axis.decimals)}
            tick={{ fill: "var(--mu)", fontSize: 12 }}
            tickLine={false}
            axisLine={false}
            label={{
              value: yTitle,
              angle: -90,
              position: "insideLeft",
              style: { fill: "var(--lab)", fontSize: 12, fontWeight: 600, textAnchor: "middle" },
            }}
          />
          <Tooltip
            content={<SensorTooltip sensor={sensor} />}
            cursor={{ stroke: "var(--lab)", strokeWidth: 2, strokeDasharray: "4 4" }}
            isAnimationActive={false}
          />
          <Area
            type="linear"
            dataKey={sensor}
            stroke="var(--c)"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="var(--c)"
            fillOpacity="var(--aro)"
            connectNulls={false}
            isAnimationActive={false}
            dot={(dot: { cx?: number; cy?: number; payload?: { ts?: number } }) => {
              const ts = dot.payload?.ts;
              if (typeof dot.cx !== "number" || typeof dot.cy !== "number" || ts === undefined || !isolated.has(ts))
                return null;
              return <circle cx={dot.cx} cy={dot.cy} r={4} fill="var(--c)" stroke="var(--nav)" strokeWidth={2} />;
            }}
            activeDot={{ r: 6, fill: "var(--nav)", stroke: "var(--c)", strokeWidth: 2 }}
          />
          {avg !== null && (
            <ReferenceLine y={avg} stroke="var(--lab)" strokeWidth={2} strokeDasharray="6 6" />
          )}
          {max && (
            <ReferenceDot
              x={max.ts}
              y={max.value}
              r={6}
              fill="var(--nav)"
              stroke="var(--c)"
              strokeWidth={2}
              label={<MarkerLabel text={t("chart.max", { value: fmt(max.value) })} place="above" bounds={bounds} />}
            />
          )}
          {min && (
            <ReferenceDot
              x={min.ts}
              y={min.value}
              r={6}
              fill="var(--nav)"
              stroke="var(--c)"
              strokeWidth={2}
              label={<MarkerLabel text={t("chart.min", { value: fmt(min.value) })} place="below" bounds={bounds} />}
            />
          )}
          {last && (
            <ReferenceDot
              x={last.ts}
              y={last.value}
              r={8}
              fill="var(--c)"
              stroke="var(--nav)"
              strokeWidth={2}
              label={<MarkerLabel text={t("chart.latest", { value: fmt(last.value) })} place="left" bounds={bounds} />}
            />
          )}
        </ComposedChart>
      </ResponsiveContainer>
    );

  return (
    <figure aria-label={ariaLabel} className="m-0 flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs leading-4 text-[var(--mu)]">
        <span className="inline-flex items-center gap-2">
          <i aria-hidden="true" className="inline-block w-6 border-t-2 border-[var(--c)]" />
          {legendName}
        </span>
        <span className="inline-flex items-center gap-2">
          <i aria-hidden="true" className="inline-block w-6 border-t-2 border-dashed border-[var(--lab)]" />
          {t("stats.average")}
        </span>
        <span className="inline-flex items-center gap-2">
          <i
            aria-hidden="true"
            className="inline-block h-3 w-3 rounded-full border-2 border-[var(--nav)] bg-[var(--c)] shadow-[0_0_0_1px_var(--c)]"
          />
          {t("chart.marks")}
        </span>
        {/* Cara membaca grafik di ujung baris legenda (satu tempat untuk
            "kunci" grafik), diringkas menjadi satu ikon info. */}
        <ChartGapsInfo />
      </div>
      <div ref={attachBody} className="h-[clamp(240px,round(down,calc(100dvh-680px),8px),416px)] w-full min-w-0 max-[760px]:h-[300px]">
        {body}
      </div>
      <figcaption className="text-center text-sm font-semibold leading-5 text-[var(--lab)]">{xTitle}</figcaption>
    </figure>
  );
}
