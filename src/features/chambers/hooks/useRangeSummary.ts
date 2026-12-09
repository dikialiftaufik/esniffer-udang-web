"use client";

import { useEffect, useRef } from "react";
import type { RangeSummary } from "../../../shared/telemetry/summary.ts";
import { applyTick, pollMsFor } from "../client/range-summary";
import type { TimeWindow } from "../client/ranges";
import type { StreamTick } from "./useChamberStream";
import { usePolledData } from "./usePolledData";

interface UseRangeSummaryArgs {
  chamberId: string;
  /** Jendela dari `resolveWindow`; bergeser tiap detik saat live. */
  window: TimeWindow;
  /** Tick SSE terbaru; menutup selisih antar-pengambilan saat live. */
  streamTick: StreamTick | null;
  /** Batasi ke satu perangkat (kartu dan nilai terakhir memakai perangkat yang sama). */
  deviceId?: string | null;
}

/**
 * Statistik semua metrik untuk jendela waktu yang dipilih
 * (`GET /api/v1/chambers/{id}/summary`).
 *
 * Diambil ulang tiap `pollMsFor(rentang)` setelah permintaan sebelumnya selesai.
 * Chamber, perangkat, panjang rentang, atau mode jendela berubah → permintaan
 * lama dibatalkan dan ringkasan baru diambil saat itu juga. Pergeseran jendela
 * live tiap detik TIDAK memulai ulang siklus: tiap permintaan memakai jendela
 * terbaru. Saat live, tick SSE yang lebih baru dari `summary.to` dimasukkan
 * langsung; tick yang tiba selagi permintaan berjalan ditambahkan ke jawabannya.
 */
export function useRangeSummary({
  chamberId,
  window,
  streamTick,
  deviceId = null,
}: UseRangeSummaryArgs) {
  const durationMs = window.toMs - window.fromMs;
  const pinned = window.anchor === "pinned";
  // Ringkasan chamber/perangkat/rentang lain tidak boleh tampil; jendela
  // riwayat dikenali dari awalnya, jendela live dari panjangnya saja.
  const identity = chamberId
    ? `${chamberId}|${deviceId ?? ""}|${durationMs}|${pinned ? window.fromMs : "live"}`
    : null;
  const cycle = `${window.anchor}|${window.anchor === "last-data" ? window.toMs : ""}`;

  // Tick yang tiba sejak permintaan terakhir dimulai.
  const pendingRef = useRef<StreamTick[]>([]);
  const { data, error, isLoading, update, retry } = usePolledData<RangeSummary>({
    identity,
    cycle,
    intervalMs: pollMsFor(durationMs),
    request: () => {
      const query = new URLSearchParams({
        from: new Date(window.fromMs).toISOString(),
        to: new Date(window.toMs).toISOString(),
      });
      if (deviceId) query.set("deviceId", deviceId);
      pendingRef.current = [];
      return {
        url: `/api/v1/chambers/${encodeURIComponent(chamberId)}/summary?${query.toString()}`,
        adjust: (summary) =>
          pendingRef.current.reduce((acc, tick) => applyTick(acc, tick), summary),
      };
    },
  });

  const latest = useRef({ anchor: window.anchor, deviceId, update });
  useEffect(() => {
    latest.current = { anchor: window.anchor, deviceId, update };
  });
  useEffect(() => {
    if (!streamTick) return;
    const { anchor, deviceId: only, update: apply } = latest.current;
    if (anchor !== "now") return;
    if (only && streamTick.device.id !== only && streamTick.device.mqttDeviceId !== only)
      return;
    pendingRef.current.push(streamTick);
    apply((summary) => applyTick(summary, streamTick));
  }, [streamTick]);

  return { summary: data, isLoading, error, retry };
}
