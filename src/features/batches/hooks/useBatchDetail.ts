"use client";

import { useParams, useRouter } from "next/navigation";
import React, { useEffect, useState } from "react";
import { useSuccessNotice } from "../../../components/ui/SuccessNotice";
import { useAuth } from "../../auth/client/AuthProvider";
import type {
  BatchDetail,
  DeviceItem,
  GroupItem,
} from "../model/view-types.ts";
import { useBatchCalibration } from "./useBatchCalibration.ts";
import { useBatchPhotos } from "./useBatchPhotos.ts";
import { useEndTesting } from "./useEndTesting.ts";
import { useSessionModal } from "./useSessionModal.ts";

export function useBatchDetail() {
  const params = useParams();

  const batchId = decodeURIComponent(params.batchId as string);

  const { user, isLoading, apiFetch } = useAuth();

  const router = useRouter();

  const [batch, setBatch] = useState<BatchDetail | null>(null);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);

  const [coldChamberDraft, setColdChamberDraft] = useState<
    Record<string, string>
  >({});

  const [savingColdChamber, setSavingColdChamber] = useState<string | null>(
    null,
  );

  const [coldChamberErrors, setColdChamberErrors] = useState<
    Record<string, string | null>
  >({});

  const [chambers, setChambers] = useState<
    Array<{ id: string; code: string; name: string }>
  >([]);

  // Butir 4: device tidak lagi dipilih; chamber menentukan device, ditampilkan
  // sebagai teks baca-saja.
  const [devices, setDevices] = useState<DeviceItem[]>([]);

  const [refreshKey, setRefreshKey] = useState(0);

  // Form edit semua bagian (ikon pensil): satu tombol, pengadaan + kondisi &
  // dokumentasi + pengelompokan dalam satu form.
  const [editOpen, setEditOpen] = useState(false);

  const [savingEdit, setSavingEdit] = useState(false);

  const [editError, setEditError] = useState<string | null>(null);

  const { message: notice, notify, dismiss } = useSuccessNotice();

  const refresh = () => setRefreshKey((k) => k + 1);

  /**
   * Sinkronisasi ringan antarperangkat: detail batch (sesi, foto, status
   * kalibrasi) dimuat ulang tiap 15 detik selama tab terlihat, dan segera
   * setelah tab kembali aktif. Status kalibrasi sendiri sudah didorong SSE
   * (`useBatchCalibrationStream`) sehingga perangkat lain melihatnya dalam
   * hitungan detik; polling ini yang merekonsiliasi sisanya bila SSE putus.
   * Dijeda saat ada modal/busy supaya isian yang sedang diketik tidak tertimpa
   * respons lama.
   */
  const canAutoRefreshRef = React.useRef(false);

  const refreshRef = React.useRef(refresh);

  const handleSaveColdChamber = async (group: GroupItem) => {
    const chamberId = coldChamberDraft[group.groupId] ?? group.chamberId ?? "";
    if (!chamberId) return;
    setSavingColdChamber(group.groupId);
    setColdChamberErrors((prev) => ({ ...prev, [group.groupId]: null }));
    try {
      const res = await apiFetch(
        `/api/v1/groups/${encodeURIComponent(group.groupId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chamberId, coldStorageMode: "chamber" }),
        },
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok)
        throw new Error(
          body.error?.message ||
            `Gagal menyimpan chamber (kode ${res.status}).`,
        );
      setBatch((current) =>
        current
          ? {
              ...current,
              sampleGroups: current.sampleGroups.map((g) =>
                g.groupId === group.groupId ? { ...g, ...body.data } : g,
              ),
            }
          : current,
      );
      setChSel((prev) => ({ ...prev, [group.groupId]: chamberId }));
      setColdChamberDraft((prev) => {
        const next = { ...prev };
        delete next[group.groupId];
        return next;
      });
      notify("Chamber pengujian berhasil disimpan.");
    } catch (err) {
      setColdChamberErrors((prev) => ({
        ...prev,
        [group.groupId]:
          err instanceof Error ? err.message : "Gagal menyimpan chamber.",
      }));
    } finally {
      setSavingColdChamber(null);
    }
  };

  /** Device yang terpasang pada chamber — pemetaan otomatis, bukan pilihan user. */
  const deviceForChamber = (chamberId: string | null): DeviceItem | null =>
    chamberId ? (devices.find((d) => d.chamberId === chamberId) ?? null) : null;

  /** Nama chamber untuk ditampilkan (butir 1). */
  const chamberName = (chamberId: string | null): string => {
    if (!chamberId) return "";
    return chambers.find((c) => c.id === chamberId)?.name ?? chamberId;
  };

  /** Label device untuk sesi yang sudah tertaut (butir 4). */
  const deviceLabel = (deviceId: string | null): string | null => {
    if (!deviceId) return null;
    return devices.find((d) => d.id === deviceId)?.mqttDeviceId ?? null;
  };

  const callJson = async (url: string, payload: unknown) => {
    const res = await apiFetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        body.error?.message ||
          `Gagal menyimpan (kode ${res.status}). Periksa koneksi lalu coba lagi.`,
      );
    }
    return typeof body.data === "object" && body.data !== null
      ? { ...body.data, _meta: body.meta }
      : body.data;
  };

  const handleLock = async () => {
    if (
      !window.confirm(
        `Kunci batch ${batchId}? Setelah terkunci tidak bisa diubah.`,
      )
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await callJson(`/api/v1/batches/${encodeURIComponent(batchId)}/lock`, {});
      notify(`Batch ${batchId} berhasil dikunci.`);
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengunci batch");
    } finally {
      setBusy(false);
    }
  };

  const ending = useEndTesting({ batchId, callJson, notify, refresh });

  const startEdit = () => setEditOpen(true);

  const closeEdit = () => {
    setEditOpen(false);
    setEditError(null);
  };

  const saveEdit = async (payload: Record<string, unknown>) => {
    setSavingEdit(true);
    setEditError(null);
    try {
      const response = await apiFetch(
        `/api/v1/batches/${encodeURIComponent(batchId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const body = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(body.error?.message ?? "Gagal menyimpan perubahan");
      closeEdit();
      notify("Data batch berhasil diperbarui.");
      refresh();
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : "Gagal menyimpan perubahan",
      );
    } finally {
      setSavingEdit(false);
    }
  };
  const calibration = useBatchCalibration({
    batch,
    user,
    batchId,
    setError,
    apiFetch,
  });
  const { calibRun, nowMs, isCalibrated, resetCalibration } = calibration;
  const photos = useBatchPhotos({
    setError,
    setBusy,
    apiFetch,
    batchId,
    notify,
    refresh,
  });

  const sessions = useSessionModal({
    batch,
    setBusy,
    setError,
    callJson,
    notify,
    refresh,
    isCalibrated,
    chambers,
    apiFetch,
    calibRun,
    nowMs,
    batchId,
    resetCalibration,
  });
  const { setChSel, sessionModal } = sessions;

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace("/login");
    }
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!user) {
      return;
    }
    let cancelled = false;
    apiFetch(`/api/v1/batches/${encodeURIComponent(batchId)}`)
      .then(async (res) => {
        if (res.status === 404) {
          throw new Error("Batch tidak ditemukan");
        }
        if (!res.ok) {
          throw new Error(`Gagal memuat (${res.status})`);
        }
        return (await res.json()).data as BatchDetail;
      })
      .then((data) => {
        if (cancelled) return;
        setBatch(data);
        setError(null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Gagal memuat batch");
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, apiFetch, batchId, refreshKey]);

  canAutoRefreshRef.current = !sessionModal && !editOpen && !busy && !ending.open;

  refreshRef.current = refresh;

  useEffect(() => {
    if (!user) return;
    const run = () => {
      if (document.visibilityState === "visible" && canAutoRefreshRef.current) {
        refreshRef.current();
      }
    };
    const interval = setInterval(run, 15_000);
    document.addEventListener("visibilitychange", run);
    window.addEventListener("focus", run);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", run);
      window.removeEventListener("focus", run);
    };
  }, [user]);

  useEffect(() => {
    if (!user) {
      return;
    }
    apiFetch("/api/v1/chambers?active=true&limit=50")
      .then(async (res) => {
        if (!res.ok) return;
        const json = await res.json();
        if (Array.isArray(json.data)) {
          setChambers(
            json.data.map((c: { id: string; code: string; name?: string }) => ({
              id: c.id,
              code: c.code,
              name: c.name || c.code,
            })),
          );
        }
      })
      .catch(() => {});
  }, [user, apiFetch]);

  // Butir 4: device diturunkan dari chamber yang terpasang — tanpa dropdown.
  useEffect(() => {
    if (!user) {
      return;
    }
    apiFetch("/api/v1/devices?limit=100")
      .then(async (res) => {
        if (!res.ok) return;
        const json = await res.json();
        if (Array.isArray(json.data)) {
          setDevices(
            json.data.map(
              (d: {
                id: string;
                mqttDeviceId?: string;
                name?: string;
                activeAssignment?: { chamber?: { id: string } | null } | null;
              }) => ({
                id: d.id,
                mqttDeviceId: d.mqttDeviceId || d.id,
                name: d.name || d.mqttDeviceId || d.id,
                chamberId: d.activeAssignment?.chamber?.id ?? null,
              }),
            ),
          );
        }
      })
      .catch(() => {});
  }, [user, apiFetch]);
  return {
    batchId,
    user,
    isLoading,
    apiFetch,
    batch,
    loading,
    error,
    busy,
    coldChamberDraft,
    setColdChamberDraft,
    savingColdChamber,
    coldChamberErrors,
    setColdChamberErrors,
    chambers,
    refreshKey,
    editOpen,
    savingEdit,
    editError,
    notice,
    dismiss,
    handleSaveColdChamber,
    deviceForChamber,
    chamberName,
    deviceLabel,
    handleLock,
    startEdit,
    closeEdit,
    saveEdit,
    calibration,
    photos,
    sessions,
    ending,
  };
}
