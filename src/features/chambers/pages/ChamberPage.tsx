"use client";

import { useParams } from "next/navigation";
import { useServerNow } from "../../../client/useServerNow";
import { dhtBanner } from "../client/panel-banners";
import { rangeMs, resolveWindow } from "../client/ranges";
import { resolveSensorDisplays } from "../client/sensor-display";
import { latestQualities } from "../client/sensor-cards";
import BatchContextStrip from "../components/dashboard/BatchContextStrip";
import DashboardHead from "../components/dashboard/DashboardHead";
import SensorCards from "../components/dashboard/SensorCards";
import SensorPanel from "../components/dashboard/SensorPanel";
import ExportPanel from "../components/ExportPanel";
import { useChamberContext } from "../hooks/useChamberContext";
import { useChamberLatest } from "../hooks/useChamberLatest";
import { useChamberStream } from "../hooks/useChamberStream";
import { useDashboardState } from "../hooks/useDashboardState";
import { useSensorCards } from "../hooks/useSensorCards";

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

  // Perangkat pertama chamber: nilai terakhir, koneksi, dan ringkasan memakai perangkat yang sama.
  const deviceStatus = data?.devices?.[0] || null;
  const reading = deviceStatus?.reading || null;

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

  // Keadaan halaman bersama: satu jendela waktu dipakai kartu, tile, grafik, dan tabel.
  const dash = useDashboardState();
  const lastDataMs = shown?.measuredAt ? Date.parse(shown.measuredAt) : null;
  const timeWindow = resolveWindow({
    mode: dash.mode,
    rangeMs: rangeMs(dash.range),
    startMs: dash.startMs,
    nowMs,
    lastDataMs: lastDataMs !== null && Number.isFinite(lastDataMs) ? lastDataMs : null,
  });
  const chamberId = resolvedChamberId || rawChamberId || "";
  const batchContext = useChamberContext(
    chamberId,
    timeWindow.anchor === "now" ? null : timeWindow.toMs,
  );
  // Satu ringkasan rentang untuk kartu dan tile. chamberId baru diteruskan
  // setelah /latest termuat, jadi permintaan pertama sudah membawa deviceId.
  const cards = useSensorCards({
    chamberId: data ? chamberId : "",
    deviceId: deviceStatus?.device?.id ?? null,
    timeWindow,
    streamTick,
    context: batchContext.context,
    quality: latestQualities(shown?.values, timeWindow.anchor),
    latestFailed: data === null && requestState === "error",
    retryLatest: refetch,
  });

  const chamberName =
    data?.chamber?.name || `Chamber ${resolvedChamberId || rawChamberId}`;
  // Tabel/CSV lama (Task 12 menggantinya): di tampilan Tabel ia mengisi panel,
  // di tampilan Grafik ia tetap tersedia di bawah panel.
  const exportPanel = (
    <ExportPanel
      key={mappedChamberId}
      chamberId={chamberId || "CH-01"}
      activeDeviceId={deviceStatus?.device?.id || null}
    />
  );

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
        cards={cards}
        timeWindow={timeWindow}
        range={dash.range}
        context={batchContext.context}
        selected={dash.sensor}
        onSelect={(sensor) => dash.set({ sensor })}
      />
      <SensorPanel
        chamberId={data ? chamberId : ""}
        deviceId={deviceStatus?.device?.id ?? null}
        dash={dash}
        timeWindow={timeWindow}
        nowMs={nowMs}
        streamTick={streamTick}
        lastMeasuredAt={shown?.measuredAt ?? null}
        connection={deviceStatus?.connection ?? null}
        isDegraded={isDegraded}
        summary={cards.summary}
        summaryLoading={cards.rangeState === "loading"}
        dht={dhtBanner({
          values: shown?.values,
          temperature: display.temperatureC,
          humidity: display.humidityPercent,
        })}
        table={exportPanel}
      />
      {dash.view === "chart" && exportPanel}
    </div>
  );
}
