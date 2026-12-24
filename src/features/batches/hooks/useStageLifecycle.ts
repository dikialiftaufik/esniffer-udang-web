"use client";

import React, { useEffect, useRef, useState } from "react";
import type { BatchDetail, SessionItem } from "../model/view-types.ts";

interface Options {
  batch: BatchDetail | null;
  setBusy: React.Dispatch<React.SetStateAction<boolean>>;
  setError: React.Dispatch<React.SetStateAction<string | null>>;
  callJson: (url: string, payload: unknown) => Promise<unknown>;
  notify: (text: string) => void;
  refresh: () => void;
  apiFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  nowMs: number;
  /** Hanya ADMIN yang boleh menyelesaikan tahap, termasuk secara otomatis. */
  isAdmin: boolean;
  /** Buka halaman Hasil sesudah tahap diselesaikan manual. */
  openResult?: (sessionId: string, message: string) => void;
}

/** Aksi atas tahap yang sudah ada: selesaikan (manual/otomatis), buka ulang, hapus. */
export function useStageLifecycle({
  batch,
  setBusy,
  setError,
  callJson,
  notify,
  refresh,
  apiFetch,
  nowMs,
  isAdmin,
  openResult,
}: Options) {
  const [cleaning, setCleaning] = useState<Record<string, boolean>>({});
  const [confirmDeleteSession, setConfirmDeleteSession] = useState<{
    sessionId: string;
    timepointCode: string;
    tahap: number;
  } | null>(null);
  const [deletingSession, setDeletingSession] = useState(false);
  const completingRef = useRef<Set<string>>(new Set());
  // Selesai otomatis dicoba sekali per tahap: kegagalan tidak dikirim ulang tiap detik.
  const autoTriedRef = useRef<Set<string>>(new Set());

  const handleReopen = async (s: SessionItem) => {
    setBusy(true);
    setError(null);
    try {
      await callJson(`/api/v1/sessions/${encodeURIComponent(s.sessionId)}/reopen`, {});
      autoTriedRef.current.delete(s.sessionId);
      notify(`Tahap ${s.timepointCode} berhasil dibuka kembali.`);
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuka ulang tahap");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    setDeletingSession(true);
    setError(null);
    try {
      const res = await apiFetch(`/api/v1/sessions/${encodeURIComponent(sessionId)}`, { method: "DELETE" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error?.message || `Gagal menghapus tahap (kode ${res.status}).`);
      }
      refresh();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus tahap pengujian");
      return false;
    } finally {
      setDeletingSession(false);
    }
  };

  const handleComplete = async (s: SessionItem, isAuto = false) => {
    if (completingRef.current.has(s.sessionId)) return;
    completingRef.current.add(s.sessionId);

    if (!isAuto && !cleaning[s.sessionId]) {
      setError("Bersihkan ruang deteksi dengan alkohol 70% dulu sebelum menyelesaikan tahap.");
      completingRef.current.delete(s.sessionId);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await callJson(
        `/api/v1/sessions/${encodeURIComponent(s.sessionId)}/complete`,
        isAuto ? { auto: true } : { cleaningDone: true },
      );
      const message = isAuto
        ? `Pengujian ${s.timepointCode} telah selesai. Data berhasil direkam.`
        : `Tahap ${s.timepointCode} berhasil diselesaikan.`;
      notify(message);
      // Selesai otomatis tidak berpindah halaman: isian dan foto yang belum
      // disimpan akan hilang, padahal cukup membuka halaman untuk memicunya.
      if (!isAuto) openResult?.(s.sessionId, message);
      refresh();
    } catch (err) {
      const reason = err instanceof Error ? err.message : "Gagal complete sesi";
      setError(isAuto ? `Tahap ${s.timepointCode} belum bisa diselesaikan otomatis: ${reason}` : reason);
      // Mungkin sudah diselesaikan perangkat lain: ambil status terbaru.
      if (isAuto) refresh();
    } finally {
      setBusy(false);
      completingRef.current.delete(s.sessionId);
    }
  };

  const handleCompleteRef = useRef(handleComplete);
  useEffect(() => {
    handleCompleteRef.current = handleComplete;
  });

  // Monitor auto-complete saat countdown mencapai batas durasi
  useEffect(() => {
    if (!isAdmin || !batch) return;
    for (const g of batch.sampleGroups) {
      for (const s of g.sessions) {
        if (s.status !== "open") {
          autoTriedRef.current.delete(s.sessionId);
          continue;
        }
        if (!s.startedAtUtc || autoTriedRef.current.has(s.sessionId)) continue;
        const elapsedSeconds = Math.floor((nowMs - Date.parse(s.startedAtUtc)) / 1000);
        if (elapsedSeconds >= (s.durationSeconds ?? 900)) {
          autoTriedRef.current.add(s.sessionId);
          void handleCompleteRef.current(s, true);
        }
      }
    }
  }, [nowMs, batch, isAdmin]);

  return {
    cleaning,
    setCleaning,
    confirmDeleteSession,
    setConfirmDeleteSession,
    deletingSession,
    handleReopen,
    handleDeleteSession,
    handleComplete,
  };
}
