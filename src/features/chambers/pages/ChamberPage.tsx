"use client";

import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useServerNow } from "../../../client/useServerNow";
import { formatWibDateTime, formatWibTime } from "../../../shared/time/datetime.ts";
import { rangeMs, resolveWindow } from "../client/ranges";
import { displayCaption, resolveSensorDisplays } from "../client/sensor-display";
import { latestQualities } from "../client/sensor-cards";
import ChartPanel from "../components/ChartPanel";
import BatchContextStrip from "../components/dashboard/BatchContextStrip";
import DashboardHead from "../components/dashboard/DashboardHead";
import SensorCards from "../components/dashboard/SensorCards";
import ExportPanel from "../components/ExportPanel";
import { useChamberContext } from "../hooks/useChamberContext";
import { useChamberLatest } from "../hooks/useChamberLatest";
import { useChamberStream } from "../hooks/useChamberStream";
import { useDashboardState } from "../hooks/useDashboardState";
import { useIngestWarning } from "../hooks/useIngestWarning";

const FRESHNESS_THRESHOLD_SECONDS = 15;

export default function Dashboard() {
  const params = useParams();
  const rawChamberId = params?.chamberId as string;

  const mappedChamberId =
    rawChamberId === "1"
      ? "CH-01"
      : rawChamberId === "2"
        ? "CH-02"
        : rawChamberId;

  // Dorongan SSE 0,5 dtk (primer): tick yang lebih baru
  // dari hasil polling langsung dipakai kartu + grafik.
  // Polling REST 0,5 dtk saat SSE mati, melambat 5 dtk saat SSE live (status tetap segar).
  const { tick: streamTick, status: streamStatus } = useChamberStream(
    mappedChamberId || null,
  );
  const { data, requestState, isDegraded, resolvedChamberId, refetch } =
    useChamberLatest(rawChamberId, { paused: streamStatus === "live" });

  // Extract first device status if available
  const deviceStatus = data?.devices?.[0] || null;
  const reading = deviceStatus?.reading || null;
  const connection = deviceStatus?.connection || null;
  const apiFresnhess = deviceStatus?.freshness || null;

  const shown =
    streamTick &&
    (!reading?.measuredAt || streamTick.measuredAt >= reading.measuredAt)
      ? {
          id: reading?.id ?? `stream-${streamTick.historySequence}`,
          measuredAt: streamTick.measuredAt,
          receivedAt: streamTick.receivedAt,
          measurementTimeQuality: streamTick.measurementTimeQuality as
            "SYNCED" | "RECONSTRUCTED" | "UNKNOWN",
          values: streamTick.values,
        }
      : reading;

  // ── Live freshness ticker ─────────────────────────────────────────────────
  // We recompute freshness locally every second so that the badge continuously
  // ages even when the poller is degraded (cached data).  API freshness is
  // used as fallback only when measuredAt is null (unknown-time readings).
  const [liveAgeSeconds, setLiveAgeSeconds] = useState<number | null>(null);
  const tickerRef = useRef<NodeJS.Timeout | null>(null);
  const measuredAtRef = useRef<string | null>(null);

  // Peringatan alat tanpa pasangan chamber (pesannya ditolak worker).
  const ingestWarn = useIngestWarning();

  useEffect(() => {
    // Stop any previous ticker
    if (tickerRef.current) {
      clearInterval(tickerRef.current);
      tickerRef.current = null;
    }

    const measuredAt = shown?.measuredAt ?? null;
    measuredAtRef.current = measuredAt;

    const compute = () => {
      const t = measuredAtRef.current;
      if (!t) {
        setLiveAgeSeconds(null);
        return;
      }
      const age = Math.max(
        0,
        Math.floor((Date.now() - new Date(t).getTime()) / 1000),
      );
      setLiveAgeSeconds(age);
    };

    compute(); // immediate call handles both null and non-null measuredAt
    if (measuredAt) {
      tickerRef.current = setInterval(compute, 1000);
    }

    return () => {
      if (tickerRef.current) clearInterval(tickerRef.current);
    };
  }, [shown?.measuredAt]);

  // Nilai tampil per sensor: nilai kini, atau nilai valid terakhir yang
  // dilabeli waktunya saat sensor melaporkan error (jangan mengarang angka).
  // "Sekarang" dari jam server (bukan Date.now saat render) agar umur nilai
  // valid terakhir dihitung stabil dan tidak melanggar aturan render murni.
  const nowMs = useServerNow(1000);
  const display = resolveSensorDisplays({
    current: shown?.values ?? null,
    latest: data?.devices?.[0]?.reading?.values ?? null,
    currentAt: shown?.measuredAt ?? null,
    nowMs,
  });

  // Keadaan halaman bersama: satu jendela waktu dipakai kartu, grafik, dan tabel.
  const dash = useDashboardState();
  const lastDataMs = shown?.measuredAt ? Date.parse(shown.measuredAt) : null;
  const timeWindow = resolveWindow({
    mode: dash.mode,
    rangeMs: rangeMs(dash.range),
    startMs: dash.startMs,
    nowMs,
    lastDataMs: lastDataMs !== null && Number.isFinite(lastDataMs) ? lastDataMs : null,
  });
  const batchContext = useChamberContext(
    resolvedChamberId || rawChamberId || "",
    timeWindow.anchor === "now" ? null : timeWindow.toMs,
  );
  const dhtError =
    shown?.values?.temperatureC?.quality === "SENSOR_ERROR" ||
    shown?.values?.humidityPercent?.quality === "SENSOR_ERROR";
  const temperatureCaption = displayCaption(display.temperatureC);

  // Derived freshness state (client-side, live)
  const liveFreshnessState: "fresh" | "stale" | "unknown" =
    liveAgeSeconds === null
      ? apiFresnhess?.state === "fresh" || apiFresnhess?.state === "stale"
        ? apiFresnhess.state
        : "unknown"
      : liveAgeSeconds <= FRESHNESS_THRESHOLD_SECONDS
        ? "fresh"
        : "stale";

  // Formatting helper for status pills
  const renderConnectionPill = () => {
    if (!connection) {
      return (
        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 text-white/50 border border-white/10 uppercase">
          Device: Belum Terpasang
        </span>
      );
    }
    const state = connection.state;
    const isOnline = state === "ONLINE";
    const isOffline = state === "OFFLINE";

    return (
      <div
        className="flex items-center gap-1.5"
        title={`Evidence: ${connection.evidence || "N/A"}`}
      >
        <span
          className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold uppercase tracking-wider flex items-center gap-1 border ${
            isOnline
              ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/30"
              : isOffline
                ? "bg-rose-500/20 text-rose-300 border-rose-500/30"
                : "bg-amber-500/20 text-amber-300 border-amber-500/30"
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              isOnline
                ? "bg-emerald-400 animate-pulse"
                : isOffline
                  ? "bg-rose-400"
                  : "bg-amber-400"
            }`}
          />
          {state}
        </span>
        {connection.lastSeenAt && (
          <span className="text-[9px] font-mono text-white/50 hidden lg:inline">
            Seen: {formatWibTime(new Date(connection.lastSeenAt))}
          </span>
        )}
      </div>
    );
  };

  const renderFreshnessPill = () => {
    // Always show something when we have any freshness info (live or API)
    const hasData = shown !== null || apiFresnhess !== null;
    if (!hasData) return null;

    const isFresh = liveFreshnessState === "fresh";
    const isStale = liveFreshnessState === "stale";
    const displayAge = liveAgeSeconds ?? apiFresnhess?.ageSeconds ?? null;

    return (
      <span
        title={
          shown?.measuredAt
            ? `Waktu ukur: ${formatWibDateTime(new Date(shown.measuredAt), true)}`
            : "Belum ada waktu ukur"
        }
        className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold uppercase tracking-wider border ${
          isFresh
            ? "bg-cyan-500/20 text-cyan-300 border-cyan-500/30"
            : isStale
              ? "bg-amber-500/20 text-amber-300 border-amber-500/30"
              : "bg-white/10 text-white/50 border-white/10"
        }`}
      >
        {isFresh
          ? "Fresh"
          : isStale
            ? `Stale (${displayAge ?? "?"}s)`
            : "Unknown Time"}
      </span>
    );
  };

  const renderRequestStatusPill = () => {
    if (isDegraded) {
      return (
        <span className="text-[10px] font-mono px-2 py-0.5 rounded font-bold uppercase tracking-wider bg-rose-500/25 text-rose-300 border border-rose-500/40 animate-pulse">
          Degraded (Cached)
        </span>
      );
    }
    if (requestState === "loading" && !data) {
      return (
        <span className="text-[10px] font-mono px-2 py-0.5 rounded font-bold uppercase tracking-wider bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
          Connecting...
        </span>
      );
    }
    return (
      <span className="text-[10px] font-mono px-2 py-0.5 rounded font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
        Poller OK
      </span>
    );
  };

  const chamberName =
    data?.chamber?.name || `Chamber ${resolvedChamberId || rawChamberId}`;

  return (
    <div className="flex flex-col gap-6">
      <DashboardHead
        chamberId={resolvedChamberId || mappedChamberId || rawChamberId}
        chamberName={chamberName}
        deviceName={deviceStatus ? deviceStatus.device.name || deviceStatus.device.mqttDeviceId : null}
        isLoaded={data !== null}
      />
      <BatchContextStrip
        context={batchContext.context}
        isLoading={batchContext.isLoading}
        error={batchContext.error}
        onRetry={batchContext.retry}
      />
      <SensorCards
        chamberId={data ? resolvedChamberId || rawChamberId || "" : ""}
        deviceId={deviceStatus?.device?.id ?? null}
        timeWindow={timeWindow}
        range={dash.range}
        streamTick={streamTick}
        context={batchContext.context}
        quality={latestQualities(shown?.values, timeWindow.anchor)}
        selected={dash.sensor}
        onSelect={(sensor) => dash.set({ sensor })}
        latestFailed={data === null && requestState === "error"}
        onRetryLatest={refetch}
      />

      {/* Status: permintaan, koneksi, kesegaran */}
      <div className="flex flex-wrap items-center gap-2">
        {renderRequestStatusPill()}
        {renderConnectionPill()}
        {renderFreshnessPill()}
      </div>

      {/* Peringatan ingest: alat tanpa pasangan chamber */}
      {ingestWarn && (
        <div
          role="alert"
          className="px-6 py-3 rounded-2xl bg-rose-500/10 backdrop-blur-md border border-rose-500/30 shadow-sm"
        >
          <p className="text-xs font-mono text-rose-200">{ingestWarn}</p>
        </div>
      )}

      {/* Banner mode riwayat: eksplisit saat data terakhir basi */}
      {liveFreshnessState === "stale" && shown?.measuredAt && (
        <div
          role="status"
          className="px-6 py-3 rounded-2xl bg-amber-500/10 backdrop-blur-md border border-amber-500/30 shadow-sm"
        >
          <p className="text-xs font-mono text-amber-200">
            Mode riwayat — alat offline sejak{" "}
            {formatWibDateTime(new Date(shown.measuredAt), true)}. Menampilkan
            data terakhir yang tersimpan.
          </p>
        </div>
      )}

      {/* Banner sensor DHT gagal: jelaskan angka redup, jangan biarkan "--" tanpa sebab */}
      {dhtError && (
        <div
          role="status"
          className="px-6 py-3 rounded-2xl bg-rose-500/10 backdrop-blur-md border border-rose-500/30 shadow-sm"
        >
          <p className="text-xs font-mono text-rose-200">
            DHT-22 gagal membaca suhu/kelembaban
            {display.temperatureC.isLastValid && temperatureCaption
              ? ` — data valid terakhir ${temperatureCaption.replace("Terakhir valid: ", "")}`
              : ""}
            .{" "}
            {display.temperatureC.isLastValid ||
            display.humidityPercent.isLastValid
              ? "Angka redup pada kartu adalah nilai valid terakhir, bukan kondisi sekarang."
              : "Belum ada nilai valid tersimpan, jadi kartu menampilkan --."}{" "}
            Periksa sensor DHT (VCC/DATA/GND, pull-up).
          </p>
        </div>
      )}

      {/* Main Grid: Chart and Export */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 min-h-[550px]">
        {/* Time-series Chart */}
        <ChartPanel
          chamberId={resolvedChamberId || rawChamberId || "CH-01"}
          lastMeasuredAt={shown?.measuredAt ?? null}
          streamTick={streamTick}
        />

        {/* CSV Export & History Panel */}
        <ExportPanel
          key={mappedChamberId}
          chamberId={resolvedChamberId || rawChamberId || "CH-01"}
          activeDeviceId={deviceStatus?.device?.id || null}
        />
      </div>
    </div>
  );
}
