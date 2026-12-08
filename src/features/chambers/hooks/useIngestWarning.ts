"use client";

import { useEffect, useState } from "react";
import { useAuth } from "../../auth/client/AuthProvider";

/**
 * Peringatan alat yang mengirim telemetri tanpa pasangan chamber: pesannya
 * ditolak worker. Dibaca dari endpoint kesehatan ingest (24 jam terakhir) agar
 * tidak hilang diam-diam; `null` berarti tidak ada yang perlu ditampilkan.
 */
export function useIngestWarning(): string | null {
  const { apiFetch } = useAuth();
  const [warning, setWarning] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiFetch("/api/v1/ingest/health?hours=24")
      .then(async (res) => {
        if (!res.ok || cancelled) return;
        const json = await res.json().catch(() => null);
        const devices = Array.isArray(json?.data?.devices)
          ? json.data.devices
          : [];
        const senders = Array.isArray(json?.data?.unknownSenders)
          ? json.data.unknownSenders
          : [];
        let dropped = 0;
        for (const d of devices) {
          const n = d?.outcomes?.["rejected:ASSIGNMENT_NOT_FOUND"];
          if (typeof n === "number") dropped += n;
        }
        for (const s of senders) {
          for (const c of Object.values(s?.outcomes ?? {})) {
            if (typeof c === "number") dropped += c;
          }
        }
        if (!cancelled && dropped > 0) {
          setWarning(
            `Ada alat mengirim tanpa pasangan chamber (${dropped} pesan ditolak 24 jam terakhir). Minta teknisi memasangkan alat ke chamber.`,
          );
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [apiFetch]);

  return warning;
}
