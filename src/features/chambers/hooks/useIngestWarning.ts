"use client";

import { useEffect, useState } from "react";
import { useAuth } from "../../auth/client/AuthProvider";
import { rejectedMessageCount } from "../client/ingest-health";

/**
 * Peringatan alat yang mengirim telemetri tanpa pasangan chamber: pesannya
 * ditolak worker. Dibaca dari endpoint kesehatan ingest (24 jam terakhir) agar
 * tidak hilang diam-diam. Mengembalikan jumlah pesan yang ditolak; `null`
 * berarti tidak ada yang perlu ditampilkan (kalimat: `panel.ingestWarning`).
 */
export function useIngestWarning(): number | null {
  const { apiFetch } = useAuth();
  const [rejected, setRejected] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiFetch("/api/v1/ingest/health?hours=24")
      .then(async (res) => {
        if (!res.ok || cancelled) return;
        const json = await res.json().catch(() => null);
        if (!cancelled) setRejected(rejectedMessageCount(json));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [apiFetch]);

  return rejected;
}
