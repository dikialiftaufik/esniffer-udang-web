"use client";

import type { ReactNode } from "react";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { useHydrated } from "../../../../client/useHydrated";
import type { RangeSummary } from "../../../../shared/telemetry/summary.ts";
import { formatSampleInterval } from "../../client/cadence";
import { xTitle, yTitleKey } from "../../client/chart-view";
import { canGoNext, historyStartFor, shiftStart } from "../../client/history-nav";
import { panelBanners, type PanelBanner } from "../../client/panel-banners";
import { connectionChip, modeNote, windowParams, type ConnectionInfo } from "../../client/panel-view";
import { rangeLabel } from "../../client/range-label";
import { rangeMs as rangeMsOf, type TimeWindow } from "../../client/ranges";
import { SENSOR_CARDS } from "../../client/sensor-cards";
import { statTiles } from "../../client/stat-tiles";
import type { StreamTick } from "../../hooks/useChamberStream";
import type { useDashboardState } from "../../hooks/useDashboardState";
import { useIngestWarning } from "../../hooks/useIngestWarning";
import { useSensorChart } from "../../hooks/useSensorChart";
import { ChartLoading } from "../ChartStateViews";
import HistoryBar from "./HistoryBar";
import PanelBanners from "./PanelBanners";
import PanelHeader from "./PanelHeader";
import SensorChart from "./SensorChart";
import StatTiles from "./StatTiles";

const DAY = 86_400_000;

export interface SensorPanelProps {
  /** Kosong = belum boleh mengambil data grafik. */
  chamberId: string;
  /** Perangkat yang sama dengan ringkasan (tile/penanda); null = belum ada. */
  deviceId: string | null;
  /** State dashboard halaman (`useDashboardState`). */
  dash: ReturnType<typeof useDashboardState>;
  /** Jendela tunggal halaman (`resolveWindow`), sama dengan kartu. */
  timeWindow: TimeWindow;
  /** Jam server (epoch ms). */
  nowMs: number;
  streamTick: StreamTick | null;
  /** Waktu ukur terakhir (ISO). */
  lastMeasuredAt: string | null;
  /** Koneksi perangkat dari /latest; null = belum ada perangkat. */
  connection: ConnectionInfo | null;
  /** Poller /latest memakai data lama karena server bermasalah. */
  isDegraded: boolean;
  /** Ringkasan rentang halaman yang juga dipakai kartu (tidak diambil dua kali). */
  summary: RangeSummary | null;
  summaryLoading: boolean;
  /** Banner DHT gagal dari halaman (`dhtBanner`). */
  dht: PanelBanner | null;
  /** Isi tampilan Tabel. */
  table: ReactNode;
}

/** Panel grafik v2: kepala + kontrol, bar riwayat, banner, tile, grafik atau tabel. */
export default function SensorPanel(props: SensorPanelProps) {
  const { t, locale } = useI18n();
  const hydrated = useHydrated();
  const { dash, timeWindow, connection } = props;
  const { fromMs, toMs, anchor } = timeWindow;
  const meta = SENSOR_CARDS[dash.sensor];
  const name = typeof meta.name === "string" ? meta.name : t(meta.name.key);
  const title =
    typeof meta.name === "string"
      ? `${name} · ${t(meta.subtitleKey)}`
      : t(dash.sensor === "temp" ? "sensor.tempTitle" : "sensor.humTitle");
  const rangeMs = rangeMsOf(dash.range);
  const rangeText = rangeLabel(dash.range, t, "long");
  const isHistory = dash.mode === "history";
  const rangeHead = t(isHistory ? "panel.rangeSpan" : "panel.rangeLast", { range: rangeText });
  const windowLine = `${rangeHead} · ${t("panel.window", windowParams(locale, fromMs, toMs))}`;

  const { attachBody, ...chart } = useSensorChart({
    chamberId: props.chamberId,
    deviceId: props.deviceId,
    sensor: dash.sensor,
    timeWindow,
    rangeMs,
    streamTick: props.streamTick,
    lastMeasuredAt: props.lastMeasuredAt,
    rangeText,
    sensorName: name,
    locale,
  });
  const note = modeNote(anchor, formatSampleInterval(chart.intervalMs, locale));
  const chip = connectionChip(connection, locale, anchor);
  const ingestRejected = useIngestWarning();
  const seenAt = connection?.lastSeenAt ?? props.lastMeasuredAt;
  const seenMs = seenAt ? Date.parse(seenAt) : Number.NaN;
  const banners = panelBanners({
    anchor,
    offlineSinceMs: Number.isFinite(seenMs) ? seenMs : null,
    isDegraded: props.isDegraded,
    ingestRejected,
    dht: props.dht,
    locale,
  });
  const metric = props.summary?.metrics[dash.sensor] ?? null;
  const tiles = statTiles({ metric, decimals: meta.decimals, unit: meta.unit, locale, withDate: toMs - fromMs > DAY });
  const x = xTitle({
    stepMs: chart.stepMs,
    intervalMs: chart.intervalMs,
    count: chart.count,
    rawCount: metric?.count ?? null,
    locale,
  });
  const ariaLabel = t("chart.summary", {
    sensor: name,
    window: windowLine,
    latest: tiles[0].value,
    min: tiles[1].value,
    max: tiles[2].value,
    average: tiles[3].value,
  });

  // Masuk riwayat selalu satu patch: mode dan awal jendela sekaligus.
  const enterHistory = (startMs = historyStartFor(timeWindow)) =>
    dash.set({ mode: "history", startMs });
  const goLive = () => dash.set({ mode: "live" });
  const lastMs = props.lastMeasuredAt ? Date.parse(props.lastMeasuredAt) : Number.NaN;
  const sectionClass = `${meta.colorClass} box-border flex min-w-0 flex-col gap-4 rounded-2xl border border-[var(--bd)] bg-[var(--nav)] px-6 pb-6 pt-5 max-[760px]:px-4`;

  // Jam server dan jendela live berbeda antara HTML server dan klien: tunggu hidrasi.
  if (!hydrated)
    return (
      <section aria-label={t("panel.label")} aria-busy="true" className={`${sectionClass} h-[640px]`}>
        <ChartLoading />
      </section>
    );

  return (
    <section aria-label={t("panel.label")} className={sectionClass}>
      <PanelHeader
        title={title}
        windowLine={windowLine}
        note={t(note.key, note.params)}
        nowMs={props.nowMs}
        chip={{ tone: chip.tone, text: t(chip.key, chip.params) }}
        mode={dash.mode}
        view={dash.view}
        range={dash.range}
        rangeButtonLabel={isHistory ? t("panel.rangeSelected", { range: rangeText }) : rangeHead}
        onMode={(mode) => (mode === "history" ? enterHistory() : goLive())}
        onView={(view) => dash.set({ view })}
        onRange={(range) => dash.set({ range })}
      />
      {isHistory && dash.startMs !== null && (
        <HistoryBar
          startMs={dash.startMs}
          rangeMs={rangeMs}
          nowMs={props.nowMs}
          onStart={(startMs) => dash.set({ startMs })}
          onShift={(direction) => {
            const startMs = shiftStart(dash.startMs ?? fromMs, rangeMs, direction);
            if (direction < 0 || canGoNext(dash.startMs ?? fromMs, rangeMs, props.nowMs))
              dash.set({ startMs });
          }}
          onLive={goLive}
        />
      )}
      <PanelBanners banners={banners} onBrowseHistory={() => enterHistory()} />
      <StatTiles tiles={tiles} busy={props.summaryLoading} />
      {dash.view === "chart" ? (
        <SensorChart
          chart={chart}
          attachBody={attachBody}
          sensor={dash.sensor}
          fromMs={fromMs}
          toMs={toMs}
          metric={metric}
          decimals={meta.decimals}
          legendName={`${name} (${meta.unit})`}
          ariaLabel={ariaLabel}
          xTitle={t(x.key, x.params)}
          yTitle={t(yTitleKey(dash.sensor))}
          onPinLast={() => Number.isFinite(lastMs) && enterHistory(lastMs - rangeMs)}
          onUnpin={goLive}
        />
      ) : (
        props.table
      )}
    </section>
  );
}
