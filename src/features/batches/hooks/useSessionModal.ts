"use client";

import { useState } from "react";
import { calibrationDone, type CalibrationRun } from "../../../shared/calibration/calibration.ts";
import { MAX_PHOTO_CAPTION_LENGTH } from "../../../shared/dataset/dataset.ts";
import { stageStartProblem } from "../../../shared/dataset/stage-order.ts";
import { parseWibInput } from "../../../shared/time/wib-input.ts";
import { chunkPhotos } from "../client/photo-queue.ts";
import { observationTempMean } from "../model/batch-wizard.ts";
import type { BatchDetail, SessionModalState } from "../model/view-types.ts";

interface Options {
  batch: BatchDetail | null;
  batchId: string;
  apiFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  callJson: (url: string, payload: unknown) => Promise<unknown>;
  setError: (message: string | null) => void;
  notify: (text: string) => void;
  refresh: () => void;
  calibRun: Record<string, CalibrationRun | null>;
  nowMs: number;
  /** Buka halaman Hasil sesudah sesi rentang waktu tersimpan. */
  openResult?: (sessionId: string, message: string) => void;
  /** Sesi tersimpan tetapi fotonya gagal: lanjutkan di halaman Edit tahap itu. */
  openEdit?: (sessionId: string, message: string) => void;
}

/** Validasi dan pengiriman isian tahap baru (suhu per udang, berat, foto, sesi). */
export function useSessionModal({
  batch,
  batchId,
  apiFetch,
  callJson,
  setError,
  notify,
  refresh,
  calibRun,
  nowMs,
  openResult,
  openEdit,
}: Options) {
  // Status kirim (`busy`, `err`) melekat pada isian yang sedang dikirim.
  const [sessionModal, setSessionModal] = useState<SessionModalState | null>(null);

  // `form` boleh diberikan pemanggil yang menyimpan isiannya sendiri.
  // Hasil `"photos"` = sesi tercipta tetapi unggah fotonya gagal.
  const handleSessionModalSubmit = async (form = sessionModal): Promise<boolean | "photos"> => {
    if (!form) return false;
    const {
      captureMode,
      startTimeWib,
      groupId,
      timepointCode,
      durationMinutes,
      shrimpTemps,
      shrimpWeightG,
      photos,
      photoCaptions,
    } = form;
    const fail = (msg: string): false => {
      setSessionModal((m) => (m ? { ...m, err: msg, busy: false } : null));
      return false;
    };
    // Suhu yang disimpan diturunkan dari baris per ekor; wajib lengkap karena
    // rata-rata dari data setengah jadi tidak boleh masuk dataset.
    const measuredTempC = observationTempMean(shrimpTemps, shrimpTemps.length);
    const weight = Number(shrimpWeightG);
    const weightOk = shrimpWeightG.trim() !== "" && Number.isFinite(weight) && weight > 0 && weight <= 2000;
    if (!(Number.isFinite(durationMinutes) && durationMinutes >= 1 && durationMinutes <= 120)) {
      return fail("Durasi pengujian harus antara 1 sampai 120 menit.");
    }
    if (!Number.isInteger(durationMinutes)) return fail("Durasi pengujian harus dalam menit bulat.");
    if (measuredTempC === null) {
      return fail(
        shrimpTemps.length < 1
          ? "Jumlah udang per tahap grup ini belum terbaca atau melebihi 1.000 baris pengukuran. Perbaiki jumlahnya di Edit kelompok."
          : "Isi suhu tiap udang pada baris per ekor dengan angka.",
      );
    }
    if (!weightOk) {
      return fail("Berat total udang harus lebih dari 0 sampai 2000 g untuk tahap ini.");
    }

    let startedAtUtc: Date | undefined;
    let endedAtUtc: Date | undefined;
    if (captureMode === "time_range") {
      if (!startTimeWib || startTimeWib.trim() === "") {
        return fail("Waktu mulai pengujian wajib diisi.");
      }
      const parsed = parseWibInput(startTimeWib);
      if (!parsed.date || parsed.error) {
        return fail("Format tanggal dan jam mulai (WIB) tidak valid.");
      }
      startedAtUtc = parsed.date;
      // Aturan yang sama dijaga server (`server/session-window.ts`).
      const others = batch?.sampleGroups.find((g) => g.groupId === groupId)?.sessions ?? [];
      const early = stageStartProblem(startedAtUtc, timepointCode, batch?.procuredAtUtc, others);
      if (early) return fail(early);
      endedAtUtc = new Date(startedAtUtc.getTime() + durationMinutes * 60_000);
      if (endedAtUtc.getTime() > Date.now() + 60_000) {
        return fail(
          'Rentang waktu yang dipilih belum selesai (waktu selesai masih di masa depan). Untuk pengujian saat ini, silakan gunakan mode "Rekam Langsung (Live)".',
        );
      }
    } else if (!calibrationDone(calibRun[groupId] ?? null, nowMs)) {
      return fail(
        "Selesaikan kalibrasi dua tahap dulu (ruang deteksi ditutup, lalu dibuka untuk ukur suhu & timbang udang) sebelum mulai rekam langsung.",
      );
    }

    const badCaption = photos.findIndex((_, i) => {
      const caption = (photoCaptions[i] ?? "").trim();
      return caption === "" || caption.length > MAX_PHOTO_CAPTION_LENGTH;
    });
    if (badCaption >= 0) {
      return fail(
        `Keterangan foto ke-${badCaption + 1} wajib diisi (maks ${MAX_PHOTO_CAPTION_LENGTH} karakter) atau fotonya dihapus dulu.`,
      );
    }
    setSessionModal((m) => (m ? { ...m, busy: true, err: null } : null));
    let createdSessionId: string | undefined;
    try {
      const chamberId = form.chamberId || batch?.sampleGroups.find((g) => g.groupId === groupId)?.chamberId || "";
      if (!chamberId) {
        return fail("Pilih ruang deteksi sebelum mengambil data.");
      }
      const payload: Record<string, unknown> = {
        timepointCode,
        warmupDone: true,
        chamberId,
        durationSeconds: durationMinutes * 60,
        shrimpTempC: measuredTempC,
        shrimpWeightG: weight,
        // Baris per ekor disimpan apa adanya; server menghitung rata-ratanya.
        shrimpTemps: shrimpTemps.map(Number),
      };
      if (startedAtUtc && endedAtUtc) {
        payload.startedAtUtc = startedAtUtc.toISOString();
        payload.endedAtUtc = endedAtUtc.toISOString();
        payload.autoBackfill = true;
      }

      const created = (await callJson(`/api/v1/groups/${encodeURIComponent(groupId)}/sessions`, payload)) as {
        sessionId?: string;
        _meta?: { linkedReadings?: number };
      };
      if (!created?.sessionId) {
        throw new Error("Server belum mengonfirmasi tahap tersimpan. Muat ulang halaman sebelum mencoba lagi.");
      }
      createdSessionId = created.sessionId;

      // Foto tahap terangkai ke sesi ini (caption wajib).
      const items = photos.map((file, i) => ({ file, caption: photoCaptions[i] }));
      for (const chunk of chunkPhotos(items)) {
        const body = new FormData();
        for (const item of chunk) body.append("photos", item.file);
        body.append("captions", JSON.stringify(chunk.map((item) => item.caption)));
        body.append("sessionId", createdSessionId);
        const res = await apiFetch(`/api/v1/batches/${encodeURIComponent(batchId)}/photos`, {
          method: "POST",
          body,
        });
        if (!res.ok) {
          const failed = await res.json().catch(() => ({}));
          throw new Error(failed.error?.message || `Gagal mengunggah foto (kode ${res.status}).`);
        }
      }
      setSessionModal(null);
      if (captureMode === "time_range") {
        const linked = created._meta?.linkedReadings;
        const message =
          linked && linked > 0
            ? `Tahap ${timepointCode} berhasil dibuat dari rentang waktu (${durationMinutes} mnt). Sebanyak ${linked} data sensor berhasil dikaitkan.`
            : `Tahap ${timepointCode} berhasil dibuat (${durationMinutes} mnt), namun belum ada data sensor yang terekam pada jam tersebut.`;
        notify(message);
        openResult?.(createdSessionId, message);
      } else {
        notify(`Tahap ${timepointCode} berhasil dimulai (${durationMinutes} menit).`);
      }
      refresh();
      return true;
    } catch (err) {
      const reason = err instanceof Error ? err.message : "Gagal menyimpan";
      // Sesi sudah tercipta: mengulang akan bentrok dengan timepoint yang sama,
      // jadi isian ditutup dan galatnya (biasanya foto) ditampilkan.
      if (createdSessionId) {
        setSessionModal(null);
        setError(reason);
        refresh();
        openEdit?.(createdSessionId, reason);
        return "photos";
      }
      setSessionModal((m) => (m ? { ...m, err: reason, busy: false } : null));
      return false;
    }
  };

  return { sessionModal, setSessionModal, handleSessionModalSubmit };
}
