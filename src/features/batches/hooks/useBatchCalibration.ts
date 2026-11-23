"use client";

import React, { useEffect, useState } from "react";
import { useServerNow } from "../../../client/useServerNow";
import {
  CALIBRATION_MAX_MINS,
  CALIBRATION_MIN_MINS,
  CALIBRATION_STEPS,
  calibrationDone,
  defaultCalibrationDurations,
  normalizeCalibrationMins,
  runFromWire,
  type CalibrationRun,
  type CalibrationWire,
} from "../../../shared/calibration/calibration.ts";
import { formatWibDateTime } from "../../../shared/time/datetime.ts";
import type { AuthUser } from "../../auth/client/AuthProvider";
import {
  readCalibrationDurations,
  saveCalibrationDurations,
} from "../client/calibration-prefs.ts";
import type { BatchDetail, GroupItem } from "../model/view-types.ts";
import { useBatchCalibrationStream } from "./useBatchCalibrationStream";

interface Options {
  batch: BatchDetail | null;
  user: AuthUser | null;
  batchId: string;
  setError: React.Dispatch<React.SetStateAction<string | null>>;
  apiFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
}

export function useBatchCalibration({
  batch,
  user,
  batchId,
  setError,
  apiFetch,
}: Options) {
  // Kalibrasi sensor per grup. Sejak Fase 0 statusnya ada di server
  // (group_calibrations) dan ikut pada GET detail batch: kalibrasi yang dimulai
  // di ponsel terlihat dan berlanjut di laptop, karena yang disimpan adalah
  // waktu mulai absolut dari jam server — bukan sisa detik di browser.
  const [calibRun, setCalibRun] = useState<
    Record<string, CalibrationRun | null>
  >({});

  /** Bentuk wire terakhir dari server, untuk menampilkan siapa & kapan. */
  const [calibWire, setCalibWire] = useState<
    Record<string, CalibrationWire | null>
  >({});

  /** Isian durasi per grup per langkah; indeks sejajar CALIBRATION_STEPS. */
  const [calibMins, setCalibMins] = useState<Record<string, string[]>>({});

  /** Durasi terakhir yang dipakai, jadi nilai awal isian grup berikutnya. */
  const [calibDurations, setCalibDurations] = useState<number[]>(
    defaultCalibrationDurations,
  );

  /** Grup yang aksinya sedang diproses server (tombol per grup, bukan seluruh halaman). */
  const [calibBusy, setCalibBusy] = useState<string | null>(null);

  // Tick timer per detik untuk live countdown sesi & kalibrasi. Nilainya
  // berasal dari jam server (lihat src/client/client-clock.ts), bukan jam perangkat:
  // kalau memakai Date.now() langsung, laptop dan HP menghitung sisa waktu yang
  // berbeda dari waktu mulai yang sama (keluhan "30:20" vs "29:15").
  const nowMs = useServerNow(1000);

  // Durasi kalibrasi terakhir jadi nilai awal isian. Ini preferensi perangkat
  // (bukan sumber kebenaran), jadi tetap dibaca dari localStorage.
  useEffect(() => {
    // Read browser preferences after hydration; the server cannot access this store.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCalibDurations(readCalibrationDurations());
  }, []);

  // Kalibrasi mengikuti data server yang datang bersama detail batch: setiap
  // perangkat membaca baris group_calibrations yang sama, sehingga hitungan
  // mundur di HP dan laptop selalu identik dan tidak ada state lokal yang bisa
  // tertinggal. Efek ini juga berjalan setiap polling memperbarui `batch`.
  useEffect(() => {
    if (!batch) return;
    const runs: Record<string, CalibrationRun | null> = {};
    const wires: Record<string, CalibrationWire | null> = {};
    for (const g of batch.sampleGroups) {
      wires[g.groupId] = g.calibration ?? null;
      runs[g.groupId] = runFromWire(g.calibration ?? null);
    }
    // Reconcile the authoritative server snapshot with local action results.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCalibWire(wires);
    setCalibRun(runs);
  }, [batch]);

  // Dorongan state kalibrasi via SSE: perangkat lain (mis. HP di chamber)
  // menerima tombol yang ditekan di laptop dalam hitungan detik, bukan setelah
  // polling 15 detik berikutnya. Payload memuat semua grup batch — grup yang
  // di-reset dikirim `null`, jadi kembali ke "belum dimulai" tanpa refresh.
  // Bila SSE putus, polling detail batch tetap merekonsiliasi semuanya.
  // `user` jadi syarat: sebelum login halaman memang dialihkan ke /login,
  // jangan buka koneksi yang pasti ditolak 401.
  const calibrationStream = useBatchCalibrationStream(user ? batchId : null);

  useEffect(() => {
    const pushed = calibrationStream.state;
    if (!pushed) return;
    const wires: Record<string, CalibrationWire | null> = {};
    const runs: Record<string, CalibrationRun | null> = {};
    for (const [groupId, wire] of Object.entries(pushed.calibrations)) {
      wires[groupId] = wire ?? null;
      runs[groupId] = runFromWire(wire ?? null);
    }
    // SSE is an external store; keep the same reconciliation order as the page.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCalibWire((prev) => ({ ...prev, ...wires }));
    setCalibRun((prev) => ({ ...prev, ...runs }));
  }, [calibrationStream.state]);

  /** Durasi satu langkah kalibrasi: isian operator, durasi terakhir, bawaan. */
  const calibMinsFor = (g: GroupItem, index: number): string =>
    calibMins[g.groupId]?.[index] ??
    String(calibDurations[index] ?? CALIBRATION_STEPS[index].defaultMins);

  /** Tulis isian satu langkah tanpa mengubah isian langkah lain di grup ini. */
  const setCalibStepMins = (g: GroupItem, index: number, value: string) => {
    setCalibMins((prev) => {
      const rows = prev[g.groupId]
        ? [...prev[g.groupId]]
        : CALIBRATION_STEPS.map((_, i) => calibMinsFor(g, i));
      rows[index] = value;
      return { ...prev, [g.groupId]: rows };
    });
  };

  /** Tombol Start Tahap terbuka hanya setelah dua tahap kalibrasi habis. */
  const isCalibrated = (groupId: string): boolean =>
    calibrationDone(calibRun[groupId] ?? null, nowMs);

  /**
   * Keterangan "siapa & kapan" untuk kalibrasi. Akun dipakai bergantian, jadi
   * nama operator + perangkat ditampilkan supaya jelas siapa yang memulai
   * hitungan di chamber — bukan hanya "kalibrasi berjalan".
   */
  const calibMetaText = (wire: CalibrationWire | null): string | null => {
    if (!wire) return null;
    const firstStart = wire.steps.find(
      (step) => step.startedAtUtc,
    )?.startedAtUtc;
    if (!firstStart) return null;
    const who = wire.updatedByOperator ?? "Tanpa nama";
    const device = wire.updatedByDevice ?? "perangkat tanpa label";
    return `Dimulai ${formatWibDateTime(new Date(firstStart))} WIB · ${who} (${device}) · rev ${wire.version}`;
  };

  /**
   * Menyimpan satu aksi kalibrasi ke server. Server yang menentukan waktu
   * mulai dan status selesai, lalu jawabannya dipakai langsung sebagai state
   * baru — tidak ada lagi salinan localStorage yang bisa berbeda antarperangkat.
   */
  const putCalibration = async (
    g: GroupItem,
    body: Record<string, unknown>,
  ): Promise<CalibrationWire | null> => {
    setCalibBusy(g.groupId);
    setError(null);
    try {
      const res = await apiFetch(
        `/api/v1/groups/${encodeURIComponent(g.groupId)}/calibration`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          json.error?.message ||
            `Gagal menyimpan kalibrasi (kode ${res.status}).`,
        );
      }
      const wire = (json.data ?? null) as CalibrationWire | null;
      setCalibWire((prev) => ({ ...prev, [g.groupId]: wire }));
      setCalibRun((prev) => ({ ...prev, [g.groupId]: runFromWire(wire) }));
      const run = runFromWire(wire);
      if (run) {
        setCalibDurations(saveCalibrationDurations(run.mins));
        setCalibMins((prev) => {
          const next = { ...prev };
          delete next[g.groupId];
          return next;
        });
      }
      return wire;
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menyimpan kalibrasi.",
      );
      return null;
    } finally {
      setCalibBusy(null);
    }
  };

  /** Mulai kalibrasi: langkah 1 (chamber tertutup) langsung berjalan. */
  const handleStartCalibration = async (g: GroupItem) => {
    const mins = CALIBRATION_STEPS.map((_, i) =>
      normalizeCalibrationMins(calibMinsFor(g, i)),
    );
    const invalid = mins.findIndex((value) => value === null);
    if (invalid >= 0) {
      setError(
        `Durasi ${CALIBRATION_STEPS[invalid].label} harus bilangan bulat ${CALIBRATION_MIN_MINS}–${CALIBRATION_MAX_MINS} menit.`,
      );
      return;
    }
    await putCalibration(g, { action: "start", durations: mins });
  };

  /** Lanjut ke langkah kalibrasi berikutnya (chamber dibuka untuk ukur suhu & timbang). */
  const handleNextCalibrationStep = async (g: GroupItem, index: number) => {
    if (index <= 0) {
      await handleStartCalibration(g);
      return;
    }
    const mins = normalizeCalibrationMins(calibMinsFor(g, index));
    if (mins === null) {
      setError(
        `Durasi ${CALIBRATION_STEPS[index].label} harus bilangan bulat ${CALIBRATION_MIN_MINS}–${CALIBRATION_MAX_MINS} menit.`,
      );
      return;
    }
    await putCalibration(g, {
      action: "advance",
      stepIndex: index,
      durationMins: mins,
    });
  };

  /**
   * Batalkan / ulangi kalibrasi di server. Dipanggil juga setelah sesi live
   * dibuat: tahap berikutnya wajib kalibrasi ulang, bukan mewarisi hitungan
   * tahap sebelumnya. Kegagalan di sini tidak boleh menggagalkan sesi yang
   * sudah tersimpan, jadi error-nya diabaikan (status server tetap benar dan
   * akan terlihat pada polling berikutnya).
   */
  const resetCalibration = async (g: GroupItem | string) => {
    const group =
      typeof g === "string"
        ? batch?.sampleGroups.find((item) => item.groupId === g)
        : g;
    const groupId = typeof g === "string" ? g : g.groupId;
    if (!group) return;
    setCalibBusy(groupId);
    try {
      const res = await apiFetch(
        `/api/v1/groups/${encodeURIComponent(groupId)}/calibration`,
        {
          method: "DELETE",
        },
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          json.error?.message ||
            `Gagal mereset kalibrasi (kode ${res.status}).`,
        );
      }
      setCalibWire((prev) => ({ ...prev, [groupId]: null }));
      setCalibRun((prev) => ({ ...prev, [groupId]: null }));
      setCalibMins((prev) => {
        const next = { ...prev };
        delete next[groupId];
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mereset kalibrasi.");
    } finally {
      setCalibBusy(null);
    }
  };
  return {
    calibRun,
    setCalibRun,
    calibWire,
    setCalibWire,
    calibMins,
    setCalibMins,
    calibDurations,
    setCalibDurations,
    calibBusy,
    setCalibBusy,
    nowMs,
    calibrationStream,
    calibMinsFor,
    setCalibStepMins,
    isCalibrated,
    calibMetaText,
    putCalibration,
    handleStartCalibration,
    handleNextCalibrationStep,
    resetCalibration,
  };
}
