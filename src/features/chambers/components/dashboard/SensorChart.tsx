"use client";

import { useCallback, useMemo, useState } from "react";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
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
import { barSizePx, baselineSplit, needsZeroBase, showsMarkers, toRangeBins } from "../../client/chart-type";
import { MIN_Y_SPAN, Y_CLAMP, xTicks, yAxis } from "../../client/chart-view";
import { createHoverStore, hoveredTs, hoverTarget } from "../../client/chart-hover";
import { isolatedPoints, viewExtremes } from "../../client/sensor-series";
import type { SeriesKey } from "../../client/series";
import { useChartType } from "../../hooks/useChartType";
import type { SensorChartData } from "../../hooks/useSensorChart";
import { ChartFetchError, ChartLoading, ChartNoticeView } from "../ChartStateViews";
import ChartLegend from "./ChartLegend";
import { MarkerLabel, XTickLabel } from "./ChartMarks";
import ChartReadout from "./ChartReadout";
import ChartToolbar from "./ChartToolbar";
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

const MARKER_SLACK_MS = 2_000;
const ACTIVE_DOT = { r: 6, fill: "var(--nav)", stroke: "var(--c)", strokeWidth: 2 };
const MARKER_DOT = { r: 3, fill: "var(--nav)", stroke: "var(--c)", strokeWidth: 2 };
const MAX_LONE_DOTS = 200;

/**
 * Grafik Recharts satu sensor: area, garis rata-rata, penanda berlabel, tooltip
 * ringkas, panel baca lima sensor, dan zoom/geser (viewport).
 */
export default function SensorChart({
  chart,
  attachBody,
  sensor,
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
  const { viewport, points, insets, buffer, stepMs, nowMs } = chart;
  const { view, isZoomed } = viewport;
  // Hover di luar state React: gerakan mouse tidak merender ulang grafik; hanya ChartReadout berlangganan.
  const [hover] = useState(createHoverStore);
  // Kursor di ruang kosong (kanan "sekarang"/di luar data): tanpa tooltip, garis bidik, dan angka.
  const [overData, setOverData] = useState(false);
  const [type, setType] = useChartType();
  const innerWidth = Math.max(chart.plotWidthPx - insets.insetLeft - insets.insetRight, 1);

  // Ref ganda: ukur lebar plot dan pasang gestur zoom/geser di wadah yang sama.
  const { ref: bindRef, ...bind } = viewport.bind;
  const setBody = useCallback(
    (element: HTMLDivElement | null) => {
      attachBody(element);
      bindRef(element);
    },
    [attachBody, bindRef],
  );

  // Tick SSE bisa sedikit mendahului jam halaman (diperbarui tiap detik):
  // penanda sejauh itu dijepit ke tepi tampilan agar tidak berkedip hilang.
  const marker = (point: Point | null | undefined) => {
    const ts = point ? Date.parse(point.at) : Number.NaN;
    if (!point || !(ts >= view.fromMs - MARKER_SLACK_MS && ts <= view.toMs + MARKER_SLACK_MS)) return null;
    return { ts: Math.min(Math.max(ts, view.fromMs), view.toMs), value: point.value };
  };
  // Zoom: Maks/Min dari titik yang tampak (penanda ringkasan bisa di luar layar).
  const extremes = useMemo(() => viewExtremes(points), [points]);
  const max = isZoomed ? extremes.max : marker(metric?.max);
  const min = isZoomed ? extremes.min : marker(metric?.min);
  const last = marker(metric?.last);
  const avg = metric?.avg ?? null;

  // Dasar rata-rata: rata-rata jendela (sama dengan tile) bila ada, selain itu rata-rata titik yang tampak.
  const base = useMemo(() => {
    if (metric?.avg != null) return metric.avg;
    const values = points.flatMap((p) => (p.value === null ? [] : [p.value]));
    return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
  }, [metric, points]);

  // Data sesuai jenis: kolom rentang (min–maks per kolom waktu), baseline (dipisah di
  // atas/bawah rata-rata), atau titik biasa.
  const bins = useMemo(
    () => (type === "range" ? toRangeBins(points, view.fromMs, view.toMs, Math.max(1, Math.floor(innerWidth / 8))) : []),
    [type, points, view.fromMs, view.toMs, innerWidth],
  );
  const split = useMemo(() => (type === "baseline" ? baselineSplit(points, base) : []), [type, points, base]);
  const data: readonly { ts: number }[] = type === "range" ? bins : type === "baseline" ? split : points;

  const axis = useMemo(() => {
    const values =
      type === "range" ? bins.flatMap((b) => [b.low, b.high]) : points.flatMap((p) => (p.value === null ? [] : [p.value]));
    if (!isZoomed) {
      if (metric?.min) values.push(metric.min.value);
      if (metric?.max) values.push(metric.max.value);
    }
    // Kolom wajib berawal dari nol: kolom terpotong melebih-lebihkan selisih.
    if (needsZeroBase(type) && values.length > 0) values.push(0);
    return yAxis(values, { minSpan: MIN_Y_SPAN[sensor], clamp: Y_CLAMP[sensor] });
  }, [type, bins, points, isZoomed, metric, sensor]);

  const ticks = xTicks(view.fromMs, view.toMs, locale);
  const tickLabels = new Map(ticks.map((tick) => [tick.ts, tick]));
  const bounds: [number, number] = [insets.insetLeft, chart.plotWidthPx - insets.insetRight];
  const fmt = (value: number) => formatNumber(locale, value, decimals);
  const markers = showsMarkers(type, points.length, innerWidth);

  // Titik tunggal (tetangganya putus) tidak punya garis, jadi digambar sebagai titik.
  const lonePoints = useMemo(
    () => (type === "columns" || type === "range" ? [] : isolatedPoints(points, MAX_LONE_DOTS)),
    [type, points],
  );

  const firstTs = points.find((p) => p.value !== null)?.ts ?? null;
  const lastTs = points.findLast((p) => p.value !== null)?.ts ?? null;
  const onHover = (state: unknown) => {
    const raw = hoveredTs(state, data);
    if (raw === null) return;
    const ts = hoverTarget(raw, { firstTs, lastTs, nowMs, toleranceMs: Math.max(2 * stepMs, 1_000) });
    hover.set(ts);
    setOverData(ts !== null);
  };
  const onLeave = () => {
    hover.set(null);
    setOverData(false);
  };

  const body =
    (chart.isLoading || chart.plotWidthPx <= 0) && points.length === 0 ? (
      <ChartLoading />
    ) : chart.error && points.length === 0 ? (
      <ChartFetchError onRetry={chart.retry} />
    ) : chart.notice || !axis ? (
      chart.notice && <ChartNoticeView notice={chart.notice} onPinLast={onPinLast} onUnpin={onUnpin} />
    ) : (
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={data}
          margin={insets.margin}
          accessibilityLayer
          onMouseMove={onHover}
          onMouseLeave={onLeave}
          onClick={onHover}
          onTouchStart={onHover}
          onTouchMove={onHover}
        >
          <CartesianGrid stroke="var(--bd)" vertical={false} />
          <CartesianGrid stroke="var(--bd)" horizontal={false} strokeDasharray="2 6" strokeOpacity={0.55} />
          <XAxis
            dataKey="ts"
            type="number"
            scale="time"
            domain={[view.fromMs, view.toMs]}
            ticks={ticks.map((tick) => tick.ts)}
            tick={<XTickLabel labels={tickLabels} />}
            interval="preserveStartEnd"
            minTickGap={12}
            height={44}
            tickLine={false}
            axisLine={{ stroke: "var(--axis)", strokeWidth: 2 }}
            allowDataOverflow
          />
          <YAxis
            type="number"
            domain={axis.domain}
            ticks={axis.ticks}
            allowDataOverflow={false}
            width={insets.yAxisWidth}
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
            active={overData ? undefined : false}
            isAnimationActive={false}
            allowEscapeViewBox={{ x: false, y: false }}
            offset={16}
            wrapperStyle={{ pointerEvents: "none", zIndex: 10 }}
          />
          {/* Ruang kosong di kanan ujung data: terisi saat data baru masuk (live). */}
          {view.toMs > nowMs && (
            <>
              <ReferenceArea x1={nowMs} x2={view.toMs} fill="var(--bd)" fillOpacity={0.55} ifOverflow="hidden" />
              <ReferenceLine x={nowMs} stroke="var(--lab)" strokeWidth={2} strokeDasharray="2 6" strokeLinecap="round" />
            </>
          )}
          {type === "area" && (
            <Area
              type="linear"
              dataKey="value"
              stroke="var(--c)"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="var(--c)"
              fillOpacity="var(--aro)"
              connectNulls={false}
              isAnimationActive={false}
              dot={false}
              activeDot={ACTIVE_DOT}
            />
          )}
          {type === "baseline" && (
            <>
              <Area
                type="linear"
                dataKey="above"
                baseValue={base}
                stroke="none"
                fill="var(--c)"
                fillOpacity="var(--aro)"
                connectNulls={false}
                isAnimationActive={false}
                dot={false}
                activeDot={false}
                legendType="none"
              />
              <Area
                type="linear"
                dataKey="below"
                baseValue={base}
                stroke="none"
                fill="var(--mu)"
                fillOpacity="var(--aro)"
                connectNulls={false}
                isAnimationActive={false}
                dot={false}
                activeDot={false}
                legendType="none"
              />
            </>
          )}
          {(type === "line" || type === "lineMarkers" || type === "step" || type === "baseline") && (
            <Line
              type={type === "step" ? "stepAfter" : "linear"}
              dataKey="value"
              stroke="var(--c)"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              connectNulls={false}
              isAnimationActive={false}
              dot={markers ? MARKER_DOT : false}
              activeDot={ACTIVE_DOT}
            />
          )}
          {type === "columns" && (
            <Bar
              dataKey="value"
              fill="var(--c)"
              barSize={barSizePx(innerWidth, points.length)}
              radius={[2, 2, 0, 0]}
              isAnimationActive={false}
            />
          )}
          {type === "range" && (
            <Bar
              dataKey="range"
              fill="var(--c)"
              fillOpacity={0.85}
              barSize={barSizePx(innerWidth, bins.length)}
              minPointSize={2}
              radius={[2, 2, 2, 2]}
              isAnimationActive={false}
            />
          )}
          {lonePoints.map((p) => (
            <ReferenceDot key={p.ts} x={p.ts} y={p.value} r={4} fill="var(--c)" stroke="var(--nav)" strokeWidth={2} />
          ))}
          {avg !== null && <ReferenceLine y={avg} stroke="var(--lab)" strokeWidth={2} strokeDasharray="6 6" />}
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
      <ChartLegend type={type} legendName={legendName} />
      <ChartToolbar type={type} onType={setType} isDetached={viewport.isDetached} onBackToLive={viewport.backToLive} />
      <div
        ref={setBody}
        {...bind}
        role="application"
        aria-label={t("chart.plotLabel")}
        className="@container relative h-[clamp(240px,round(down,calc(100dvh-680px),8px),416px)] w-full min-w-0 select-none max-[760px]:h-[300px]"
      >
        {body}
      </div>
      <ChartReadout hover={hover} buffer={buffer} fromMs={view.fromMs} toMs={view.toMs} stepMs={stepMs} sensor={sensor} />
      <figcaption className="text-center text-sm font-semibold leading-5 text-[var(--lab)]">{xTitle}</figcaption>
    </figure>
  );
}
