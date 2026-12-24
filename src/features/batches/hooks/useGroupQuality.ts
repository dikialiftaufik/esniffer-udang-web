"use client";

import { useEffect, useState } from "react";
import type { DeliveryQuality } from "../../../shared/telemetry/delivery-quality.ts";

interface State {
  status: "loading" | "error" | "ready";
  quality: DeliveryQuality | null;
  error?: string;
}

/**
 * Kualitas data satu kelompok. Dimuat ulang tiap `refreshKey` berubah; angka
 * lama tetap tampil selama memuat ulang supaya card tidak berkedip.
 */
export function useGroupQuality(
  apiFetch: (url: string) => Promise<Response>,
  groupId: string,
  refreshKey: unknown,
) {
  const [state, setState] = useState<State>({ status: "loading", quality: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    apiFetch(`/api/v1/groups/${encodeURIComponent(groupId)}/quality`)
      .then(async (res) => {
        const body = await res.json().catch(() => null);
        if (!res.ok)
          throw new Error(body?.error?.message || `Gagal memuat (${res.status})`);
        if (!cancelled)
          setState({ status: "ready", quality: body?.data ?? null });
      })
      .catch((err: unknown) => {
        if (!cancelled)
          setState({
            status: "error",
            quality: null,
            error: err instanceof Error ? err.message : "Gagal memuat batch",
          });
      });
    return () => {
      cancelled = true;
    };
  }, [apiFetch, groupId, refreshKey, attempt]);

  const retry = () => {
    setState({ status: "loading", quality: null });
    setAttempt((n) => n + 1);
  };

  return { ...state, retry };
}
