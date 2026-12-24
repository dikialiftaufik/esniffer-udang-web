"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Area, AreaChart, CartesianGrid, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatNumber } from "../../../../client/i18n/format";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { useHydrated } from "../../../../client/useHydrated";
import { formatWibTime } from "../../../../shared/time/datetime.ts";
import { MIN_Y_SPAN, Y_CLAMP, chartInsets, yAxis } from "../../client/chart-view";
import { SENSOR_CARDS } from "../../client/sensor-cards";
import { STEP_MS, type SeriesKey } from "../../client/series";
import {
  BASELINE_MS,
  elapsedTicks,
  isLone,
  sessionRows,
  type SessionReading,
  type SessionSensor,
} from "../../client/session-series";
import { useChartViewport } from "../../hooks/useChartViewport";
import { ChartNoticeView } from "../ChartStateViews";
import ChartGapsInfo from "../dashboard/ChartGapsInfo";

export interface SessionChartProps {
  /** Semua digambar bersama pada satu sumbu Y. */
  sensors: readonly SessionSensor[];
  /** Sumbu Y mulai dari nol (sensor gas). */
  fromZero?: boolean;
  tall?: boolean;
  /** Nama grafik untuk pembaca layar. */
  label: string;
  legend?: ReactNode;
  readings: readonly SessionReading[];
  startedAtUtc: string;
  endedAtUtc: string | null;
}

const KEY: Record<SessionSensor, SeriesKey> = {
  mq137: "mq137",
  mq136: "mq136",
  mq4: "mq4",
  temperature: "temp",
  humidity: "hum",
};

const noop = () => {};

/**
 * Grafik area sesi pengujian. Zoom dan geser sama dengan grafik dashboard
 * (`useChartViewport`); tanpa pilihan jenis grafik.
 */
export default function SessionChart({
  sensors,
  fromZero = false,
  tall = false,
  label,
  legend,
  readings,
  startedAtUtc,
  endedAtUtc,
}: SessionChartProps) {
  const { t, locale } = useI18n();
  const hydrated = useHydrated();
  const rows = useMemo(() => sessionRows(readings), [readings]);
  const fromMs = Math.min(Date.parse(startedAtUtc), rows[0]?.ts ?? Infinity);
  const toMs = Math.max(endedAtUtc ? Date.parse(endedAtUtc) : 0, rows.at(-1)?.ts ?? 0, fromMs + BASELINE_MS);

  const [body, setBody] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!body || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => setWidth(Math.floor(entries[0]?.contentRect.width ?? 0)));
    observer.observe(body);
    return () => observer.disconnect();
  }, [body]);
  // Kanan 32 px: separuh label waktu terakhir ("900 detik") tidak terpotong.
  const base = chartInsets(width);
  const insets = { ...base, insetRight: 32 };

  const getExtent = useCallback(
    () => (rows.length ? { firstTs: rows[0].ts, lastTs: rows[rows.length - 1].ts } : null),
    [rows],
  );
  const viewport = useChartViewport({
    bounds: { fromMs, toMs },
    stepMs: STEP_MS,
    live: false,
    resetKey: `${fromMs}|${toMs}`,
    getExtent,
    insetLeft: insets.insetLeft,
    insetRight: insets.insetRight,
  });
  const { view } = viewport;
  const { ref: bindRef, ...bind } = viewport.bind;
  const attach = useCallback(
    (element: HTMLDivElement | null) => {
      setBody(element);
      bindRef(element);
    },
    [bindRef],
  );

  // Sumbu Y mengikuti nilai yang tampak, jadi memperbesar memperlihatkan detail.
  const axis = useMemo(() => {
    const values = rows.flatMap((row) =>
      row.ts < view.fromMs || row.ts > view.toMs
        ? []
        : sensors.flatMap((key) => (row[key] === null ? [] : [row[key] as number])),
    );
    if (fromZero && values.length > 0) values.push(0);
    const only = fromZero ? undefined : KEY[sensors[0]];
    return yAxis(values, { minSpan: only && MIN_Y_SPAN[only], clamp: only && Y_CLAMP[only] });
  }, [rows, sensors, fromZero, view.fromMs, view.toMs]);

  const seconds = (ts: number) => (ts - fromMs) / 1000;
  const tick = (ts: number) => t("detail.result.tick", { n: formatNumber(locale, seconds(ts), 0) });
  const ticks = elapsedTicks(seconds(view.fromMs), seconds(view.toMs), width < 480 ? 3 : 6).map(
    (s) => fromMs + s * 1000,
  );
  const hasValues = rows.some((row) => sensors.some((key) => row[key] !== null));
  const nameOf = (key: SessionSensor) => {
    const name = SENSOR_CARDS[KEY[key]].name;
    return typeof name === "string" ? name : t(name.key);
  };

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div
        ref={attach}
        {...bind}
        role="application"
        aria-label={`${label}. ${t("chart.plotLabel")}`}
        className={`${tall ? "h-72 xl:h-96" : "h-64"} w-full min-w-0 select-none`}
      >
        {hydrated &&
          (!hasValues || !axis ? (
            // Tanpa nilai: kerangka tetap, pesannya menyebut penyebab yang benar.
            <ChartNoticeView
              notice={
                readings.length === 0
                  ? { key: "detail.result.empty", params: {}, action: null }
                  : {
                      key: "notice.noValuesPinned",
                      params: { sensor: sensors.map(nameOf).join(", ") },
                      action: null,
                    }
              }
              onPinLast={noop}
              onUnpin={noop}
            />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={rows} margin={{ top: 8, right: insets.insetRight, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="var(--bd)" vertical={false} />
                <XAxis
                  dataKey="ts"
                  type="number"
                  domain={[view.fromMs, view.toMs]}
                  ticks={ticks}
                  tickFormatter={tick}
                  tick={{ fontSize: 14, fill: "var(--mu)" }}
                  tickLine={false}
                  minTickGap={8}
                  allowDataOverflow
                />
                <YAxis
                  type="number"
                  domain={axis.domain}
                  ticks={axis.ticks}
                  width={insets.yAxisWidth}
                  tickFormatter={(value: number) => formatNumber(locale, value, axis.decimals)}
                  tick={{ fontSize: 14, fill: "var(--mu)" }}
                  tickLine={false}
                  axisLine={false}
                />
                <ReferenceArea
                  x1={fromMs}
                  x2={fromMs + BASELINE_MS}
                  fill="var(--navontx)"
                  fillOpacity={0.08}
                  stroke="var(--axis)"
                  strokeDasharray="4 4"
                  ifOverflow="hidden"
                />
                <Tooltip
                  isAnimationActive={false}
                  cursor={{ stroke: "var(--lab)", strokeDasharray: "4 4" }}
                  content={({ active, payload, label: at }) =>
                    active && payload?.length ? (
                      <div className="rounded-lg border border-[var(--menubd)] bg-[var(--menu)] p-2 text-xs leading-4 text-[var(--tx)]">
                        <div className="font-semibold">
                          {tick(Number(at))} · {formatWibTime(new Date(Number(at)))} WIB
                        </div>
                        {payload.map((entry) => {
                          const key = entry.dataKey as SessionSensor;
                          const meta = SENSOR_CARDS[KEY[key]];
                          return (
                            <div key={key} className={`${meta.colorClass} text-[var(--tx2)]`}>
                              {nameOf(key)}: {formatNumber(locale, Number(entry.value), meta.decimals)} {meta.unit}
                            </div>
                          );
                        })}
                      </div>
                    ) : null
                  }
                />
                {sensors.map((key) => (
                  <Area
                    key={key}
                    type="linear"
                    dataKey={key}
                    className={SENSOR_CARDS[KEY[key]].colorClass}
                    stroke="var(--c)"
                    strokeWidth={2}
                    fill="var(--c)"
                    fillOpacity={sensors.length > 1 ? 0.08 : 0.16}
                    dot={({ cx, cy, index }: { cx?: number; cy?: number; index?: number }) =>
                      isLone(rows, index ?? -1, key) ? (
                        <circle key={index} cx={cx} cy={cy} r={2} fill="var(--c)" />
                      ) : (
                        <g key={index} />
                      )
                    }
                    activeDot={false}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          ))}
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        {legend}
        <ChartGapsInfo />
      </div>
    </div>
  );
}
