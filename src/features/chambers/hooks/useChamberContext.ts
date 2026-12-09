"use client";

import type { ChamberContext } from "../../../shared/telemetry/context.ts";
import { usePolledData } from "./usePolledData";

/** Selang pengambilan ulang saat live (sesi bisa mulai atau selesai kapan saja). */
const LIVE_INTERVAL_MS = 15_000;

/**
 * Konteks batch dan sesi aktif chamber (`GET /api/v1/chambers/{id}/context`).
 * `atMs` null = live: tanpa parameter `at` dan diambil ulang tiap 15 detik.
 * `atMs` berisi waktu (akhir jendela riwayat atau data terakhir) diambil sekali
 * untuk waktu itu. Konteks chamber atau waktu lain tidak pernah tampil.
 */
export function useChamberContext(chamberId: string, atMs: number | null) {
  const at = atMs !== null && Number.isFinite(atMs) ? atMs : null;
  const { data, error, isLoading, retry } = usePolledData<ChamberContext>({
    identity: chamberId ? `${chamberId}|${at ?? "live"}` : null,
    intervalMs: at === null ? LIVE_INTERVAL_MS : null,
    request: () => {
      const base = `/api/v1/chambers/${encodeURIComponent(chamberId)}/context`;
      return {
        url:
          at === null
            ? base
            : `${base}?at=${encodeURIComponent(new Date(at).toISOString())}`,
      };
    },
  });
  return { context: data, isLoading, error, retry };
}
