"use client";

import { useEffect, useRef, useState } from "react";
import type { ApiFetch } from "../client/batch-draft.ts";
import type { BatchDetail } from "../model/view-types.ts";

interface Data {
  batch: BatchDetail;
  chambers: { id: string; name: string; code: string }[];
  devices: { id: string; mqttDeviceId: string }[];
}

/**
 * Data halaman Edit tahap. Tanpa muat ulang berkala: `revisionId` adalah revisi
 * yang sedang disunting, dan hanya maju oleh simpanan sendiri atau muat ulang
 * yang diminta. Kalau mengikuti polling, perubahan orang lain tertimpa diam-diam.
 */
export function useSessionEdit(apiFetch: ApiFetch, batchId: string) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revisionId, setRevisionId] = useState<string | null>(null);
  const [generation, setGeneration] = useState(0);
  const [version, setVersion] = useState(0);
  const needsRevision = useRef(true);

  useEffect(() => {
    let alive = true;
    const read = async (url: string) => {
      const res = await apiFetch(url);
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error?.message ?? `Gagal memuat (${res.status})`);
      return body.data;
    };
    Promise.all([
      read(`/api/v1/batches/${encodeURIComponent(batchId)}`),
      read("/api/v1/chambers?limit=50"),
      read("/api/v1/devices?limit=100"),
    ])
      .then(([batch, chambers, devices]) => {
        if (!alive) return;
        setData({
          batch,
          chambers,
          devices: devices.map((d: { id: string; mqttDeviceId?: string }) => ({
            id: d.id,
            mqttDeviceId: d.mqttDeviceId || d.id,
          })),
        });
        setError(null);
        if (needsRevision.current) {
          needsRevision.current = false;
          setRevisionId(batch.revisionId ?? null);
          setGeneration((g) => g + 1);
        }
      })
      .catch((err: Error) => {
        if (alive) setError(err.message);
      });
    return () => {
      alive = false;
    };
  }, [apiFetch, batchId, version]);

  return {
    data,
    error,
    revisionId,
    /** Kunci pemasangan isian: berubah saat isian harus diganti data server. */
    generation,
    version,
    refresh: () => setVersion((v) => v + 1),
    /** Sesudah konflik: ambil revisi terbaru dan ganti isian. */
    reload: () => {
      needsRevision.current = true;
      setVersion((v) => v + 1);
    },
    saved: (next: string | null) => {
      setRevisionId(next);
      setVersion((v) => v + 1);
    },
  };
}
