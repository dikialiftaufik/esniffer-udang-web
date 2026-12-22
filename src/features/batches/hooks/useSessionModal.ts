"use client";

import { errorText } from "../../../client/i18n/error-text.ts";
import type { SessionModalState } from "../model/view-types.ts";

import React, { useEffect, useState } from "react";
import {
  calibrationDone,
  type CalibrationRun,
} from "../../../shared/calibration/calibration.ts";
import {
  MAX_PHOTO_CAPTION_LENGTH,
  wibDateTimeLocal,
} from "../../../shared/dataset/dataset.ts";
import {
  DEFAULT_DURATION_MINS,
  DEFAULT_DURATION_SECONDS,
  SD_TIMEPOINTS,
  SR_TIMEPOINTS,
} from "../components/detail-presentation.tsx";
import {
  observationRowCount,
  observationTempMean,
} from "../model/batch-wizard.ts";
import { parseWibInput } from "../../../shared/time/wib-input.ts";
import type {
  BatchDetail,
  GroupItem,
  SessionItem,
} from "../model/view-types.ts";

interface Options {
  batch: BatchDetail | null;
  setBusy: React.Dispatch<React.SetStateAction<boolean>>;
  setError: React.Dispatch<React.SetStateAction<string | null>>;
  callJson: (url: string, payload: unknown) => Promise<unknown>;
  notify: (text: string) => void;
  refresh: () => void;
  isCalibrated: (groupId: string) => boolean;
  chambers: { id: string; code: string; name: string }[];
  apiFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  calibRun: Record<string, CalibrationRun | null>;
  nowMs: number;
  batchId: string;
  resetCalibration: (g: GroupItem | string) => Promise<void>;
}

export function useSessionModal({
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
}: Options) {
  // form sesi per grup
  const [tpSel, setTpSel] = useState<Record<string, string>>({});

  const [cleaning, setCleaning] = useState<Record<string, boolean>>({});

  const [chSel, setChSel] = useState<Record<string, string>>({});

  // Input timepoint kustom per grup
  const [customTp, setCustomTp] = useState<Record<string, string>>({});

  // Konfirmasi hapus tahap pengujian
  const [confirmDeleteSession, setConfirmDeleteSession] = useState<{
    sessionId: string;
    timepointCode: string;
    tahap: number;
  } | null>(null);

  const [deletingSession, setDeletingSession] = useState(false);

  // Sesi yang sedang dibuka modal grafiknya
  const [resultModalSessionId, setResultModalSessionId] = useState<
    string | null
  >(null);

  const completingRef = React.useRef<Set<string>>(new Set());

  // Modal form pra-sesi: input suhu berat foto sebelum start sesi atau ambil data waktu.
  // Suhu disimpan sebagai baris per ekor (`shrimpTemps`), bukan satu angka:
  // jumlah udang per sesi grup menentukan panjangnya, dan kolom "Suhu udang"
  // yang tersimpan adalah rata-ratanya (lihat observationTempMean).
  const [sessionModal, setSessionModal] = useState<SessionModalState | null>(
    null,
  );

  const [checkingData, setCheckingData] = useState(false);

  const [dataCheckResult, setDataCheckResult] = useState<{
    ok: boolean;
    msg: string;
  } | null>(null);

  const usedCodes = (g: GroupItem): Set<string> =>
    new Set(
      g.sessions
        .filter((s) => s.status !== "incomplete")
        .map((s) => s.timepointCode),
    );

  /** Grup milik modal tahap yang sedang terbuka — sumber jumlah udang per sesi. */
  const modalGroupOf = (groupId: string): GroupItem | null =>
    batch?.sampleGroups.find((g) => g.groupId === groupId) ?? null;

  const handleReopen = async (s: SessionItem) => {
    setBusy(true);
    setError(null);
    try {
      await callJson(
        `/api/v1/sessions/${encodeURIComponent(s.sessionId)}/reopen`,
        {},
      );
      notify(`Sesi ${s.timepointCode} berhasil dibuka kembali.`);
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuka ulang sesi");
    } finally {
      setBusy(false);
    }
  };

  const suggestNext = (g: GroupItem): string => {
    const seq = g.storageCondition === "cold" ? SD_TIMEPOINTS : SR_TIMEPOINTS;
    const used = usedCodes(g);
    const nextInSeq = seq.find((t) => !used.has(t));
    if (nextInSeq) return nextInSeq;
    const sorted = [...g.sessions].sort(
      (a, b) => b.elapsedHours - a.elapsedHours,
    );
    if (sorted.length === 0) return "H0";
    if (g.storageCondition === "cold") {
      return `H${sorted[0].elapsedHours + 12}`;
    }
    return `H${sorted[0].elapsedHours + 6}`;
  };

  const handleCreateSession = async (
    g: GroupItem,
    captureMode: "live" | "time_range" = "live",
  ) => {
    let timepointCode = tpSel[g.groupId] || suggestNext(g);
    if (timepointCode === "CUSTOM") {
      timepointCode = (customTp[g.groupId] || "").trim().toUpperCase();
      if (!/^(H|D)[0-9]+$/.test(timepointCode)) {
        setError(
          "Format timepoint kustom harus diawali H (jam) atau D (hari) diikuti angka, misal H3 atau D15",
        );
        return;
      }
    }
    const used = usedCodes(g);
    if (used.has(timepointCode)) {
      setError(
        `Timepoint ${timepointCode} sudah digunakan dalam grup ini. Gunakan kode timepoint yang lain.`,
      );
      return;
    }
    if (captureMode === "live" && !isCalibrated(g.groupId)) {
      setError(
        "Selesaikan kalibrasi dua tahap dulu: chamber tertutup, lalu chamber dibuka untuk ukur suhu & timbang udang.",
      );
      return;
    }
    const defaultMins = DEFAULT_DURATION_MINS;
    const defaultChamberId =
      chSel[g.groupId] ||
      g.chamberId ||
      (chambers.length === 1 ? chambers[0].id : "");
    const defaultStart =
      captureMode === "time_range"
        ? new Date(Date.now() - defaultMins * 60_000)
        : new Date();
    setDataCheckResult(null);
    // Modal form tahap baru: isi suhu/berat/foto dulu, sesi dibuat setelah submit.
    setSessionModal({
      mode: "create",
      captureMode,
      startTimeWib: wibDateTimeLocal(defaultStart),
      groupId: g.groupId,
      chamberId: defaultChamberId,
      timepointCode,
      durationMinutes: defaultMins,
      shrimpTemps: Array.from(
        { length: observationRowCount(g.sampleShrimpCount) },
        () => "",
      ),
      shrimpWeightG: "",
      photos: [],
      photoPreviews: [],
      photoCaptions: [],
      err: null,
      busy: false,
    });
  };

  const handleDeleteSession = async (sessionId: string) => {
    setDeletingSession(true);
    setError(null);
    try {
      const res = await apiFetch(
        `/api/v1/sessions/${encodeURIComponent(sessionId)}`,
        {
          method: "DELETE",
        },
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          body.error?.message || `Gagal menghapus tahap (kode ${res.status}).`,
        );
      }
      notify(
        `Tahap ${confirmDeleteSession?.timepointCode ?? ""} berhasil dihapus.`,
      );
      setConfirmDeleteSession(null);
      refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menghapus tahap pengujian",
      );
    } finally {
      setDeletingSession(false);
    }
  };

  const openSessionEdit = (g: GroupItem, s: SessionItem) => {
    // Ikon pensil di tabel riwayat: koreksi data observasi satu tahap.
    // Input type=number memakai titik desimal, jadi prefill tanpa konversi.
    // Mode edit sengaja satu baris: yang tersimpan di sesi hanya satu angka
    // rata-rata, jadi tidak ada pengukuran per ekor yang bisa ditampilkan.
    setSessionModal({
      mode: "edit",
      groupId: g.groupId,
      sessionId: s.sessionId,
      timepointCode: s.timepointCode,
      durationMinutes: s.durationSeconds
        ? Math.round(s.durationSeconds / 60)
        : DEFAULT_DURATION_MINS,
      shrimpTemps: [s.shrimpTempC === null ? "" : String(s.shrimpTempC)],
      shrimpWeightG: s.shrimpWeightG === null ? "" : String(s.shrimpWeightG),
      original: {
        temp: s.shrimpTempC === null ? "" : String(s.shrimpTempC),
        weight: s.shrimpWeightG === null ? "" : String(s.shrimpWeightG),
        rows: s.shrimpTemps?.length ?? 0,
        revisionId: batch?.revisionId ?? null,
      },
      photos: [],
      photoPreviews: [],
      photoCaptions: [],
      err: null,
      busy: false,
    });
  };

  /** Nomor tahap dinamis = posisi timepoint urut di tabel. */
  const tahapOf = (g: GroupItem, timepointCode: string): number => {
    const idx = g.sessions.findIndex((s) => s.timepointCode === timepointCode);
    if (idx >= 0) return idx + 1;
    const seq = g.storageCondition === "cold" ? SD_TIMEPOINTS : SR_TIMEPOINTS;
    const i = seq.indexOf(timepointCode);
    return i >= 0 ? i + 1 : g.sessions.length + 1;
  };

  // Handler submit modal tahap: simpan suhu/berat (+foto) lalu buat/tandai sesi.
  // `form` boleh diberikan pemanggil yang menyimpan isiannya sendiri (wizard).
  // Hasil `"photos"` = sesi tercipta tetapi unggah fotonya gagal.
  const handleSessionModalSubmit = async (form = sessionModal): Promise<boolean | "photos"> => {
    if (!form) return false;
    const {
      mode,
      captureMode,
      startTimeWib,
      groupId,
      sessionId,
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
    // Suhu yang disimpan diturunkan dari baris per ekor (mode create) atau dari
    // satu angka tersimpan (mode edit). Di mode edit baris kosong tetap sah:
    // artinya pengguna menghapus nilai lama, jadi hanya isian terisi yang
    // divalidasi. Mode create wajib lengkap karena rata-rata dari data
    // setengah jadi tidak boleh masuk dataset.
    const tempRowCount = mode === "edit" ? 1 : shrimpTemps.length;
    const measuredTempC = observationTempMean(shrimpTemps, tempRowCount);
    const tempBlank = mode === "edit" && (shrimpTemps[0] ?? "").trim() === "";
    const tempOk =
      mode === "edit"
        ? tempBlank || measuredTempC !== null
        : measuredTempC !== null;
    const weightOk =
      shrimpWeightG.trim() === ""
        ? mode === "edit"
        : Number.isFinite(Number(shrimpWeightG)) &&
          Number(shrimpWeightG) > 0 &&
          Number(shrimpWeightG) <= 2000;
    const durationOk =
      Number.isFinite(durationMinutes) &&
      durationMinutes >= 1 &&
      durationMinutes <= 120;
    if (!durationOk) {
      return fail("Durasi pengujian harus antara 1 sampai 120 menit.");
    }
    if (!tempOk) {
      if (tempRowCount < 1) {
        return fail(
          "Jumlah udang per sesi grup ini belum terbaca atau melebihi 1.000 baris pengukuran. Perbaiki pengelompokan batch sebelum memulai sesi.",
        );
      } else if (mode === "edit") {
        fail("Suhu udang harus berupa angka (desimal pakai titik).");
      } else {
        fail("Isi suhu tiap udang pada baris per ekor dengan angka.");
      }
      return false;
    }
    if (!weightOk) {
      return fail(
        "Berat total udang harus lebih dari 0 sampai 2000 g untuk tahap ini.",
      );
    }

    let startedAtUtc: Date | undefined;
    let endedAtUtc: Date | undefined;
    if (mode === "create" && captureMode === "time_range") {
      if (!startTimeWib || startTimeWib.trim() === "") {
        return fail("Waktu mulai pengujian wajib diisi.");
      }
      const parsed = parseWibInput(startTimeWib);
      if (!parsed.date || parsed.error) {
        return fail("Format tanggal dan jam mulai (WIB) tidak valid.");
      }
      startedAtUtc = parsed.date;
      endedAtUtc = new Date(startedAtUtc.getTime() + durationMinutes * 60_000);
      if (endedAtUtc.getTime() > Date.now() + 60_000) {
        return fail(
          'Rentang waktu yang dipilih belum selesai (waktu selesai masih di masa depan). Untuk pengujian saat ini, silakan gunakan mode "Rekam Langsung (Live)".',
        );
      }
    } else if (
      mode === "create" &&
      captureMode !== "time_range" &&
      !calibrationDone(calibRun[groupId] ?? null, nowMs)
    ) {
      return fail(
        "Selesaikan kalibrasi dua tahap dulu (chamber tertutup, lalu chamber dibuka untuk ukur suhu & timbang udang) sebelum mulai rekam langsung.",
      );
    }

    if (photos.length > 0) {
      const badCaption = photoCaptions.findIndex(
        (c) => c.trim() === "" || c.trim().length > MAX_PHOTO_CAPTION_LENGTH,
      );
      if (badCaption >= 0) {
        return fail(
          `Caption foto ke-${badCaption + 1} wajib diisi (maks ${MAX_PHOTO_CAPTION_LENGTH} karakter) atau fotonya dihapus dulu.`,
        );
      }
    }
    setSessionModal((m) => (m ? { ...m, busy: true, err: null } : null));
    let createdSessionId: string | undefined;
    try {
      // 1. Suhu/berat: yang dikirim adalah nilai turunan (rata-rata baris per
      // ekor) di mode create, atau angka tunggal tersimpan di mode edit.
      const shrimpFields: Record<string, unknown> = {};
      if (measuredTempC !== null) shrimpFields.shrimpTempC = measuredTempC;
      if (shrimpWeightG.trim() !== "")
        shrimpFields.shrimpWeightG = Number(shrimpWeightG);

      let linkedCount: number | undefined;

      if (mode === "edit") {
        // Hanya field yang diubah: rata-rata lama yang ikut terkirim akan
        // membuang suhu per udang hasil koreksi orang lain.
        const original = form.original;
        const changes: Record<string, unknown> = {};
        if (!original || (shrimpTemps[0] ?? "").trim() !== original.temp) changes.shrimpTempC = measuredTempC;
        if (!original || shrimpWeightG.trim() !== original.weight)
          changes.shrimpWeightG = shrimpWeightG.trim() === "" ? null : Number(shrimpWeightG);
        if (
          "shrimpTempC" in changes &&
          original?.rows &&
          !window.confirm(
            errorText(globalThis.document?.documentElement.lang ?? "id", "Mengubah suhu rata-rata akan menghapus suhu per udang sesi ini. Lanjutkan?"),
          )
        )
          return fail("Perubahan suhu dibatalkan. Koreksi per udang tersedia di Edit data.");
        if (Object.keys(changes).length) {
          const res = await apiFetch(
            `/api/v1/sessions/${encodeURIComponent(sessionId ?? "")}`,
            {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                ...(original ? { baseRevisionId: original.revisionId } : {}),
                ...changes,
              }),
            },
          );
          const body = await res.json().catch(() => ({}));
          if (!res.ok)
            throw new Error(
              body.error?.message ||
                `Gagal menyimpan data tahap (kode ${res.status}).`,
            );
        }
      } else {
        const chosenChamberId =
          form.chamberId ||
          chSel[groupId] ||
          batch?.sampleGroups.find((g) => g.groupId === groupId)?.chamberId ||
          "";
        if (!chosenChamberId) {
          return fail("Pilih chamber sebelum membuat sesi.");
        }

        const durationSeconds = durationMinutes * 60;
        const payload: Record<string, unknown> = {
          timepointCode,
          warmupDone: true,
          chamberId: chosenChamberId,
          durationSeconds,
          ...shrimpFields,
          // Baris per ekor disimpan apa adanya; server menghitung rata-ratanya.
          shrimpTemps: shrimpTemps.slice(0, tempRowCount).map(Number),
        };

        if (captureMode === "time_range" && startedAtUtc && endedAtUtc) {
          payload.startedAtUtc = startedAtUtc.toISOString();
          payload.endedAtUtc = endedAtUtc.toISOString();
          payload.autoBackfill = true;
        }

        const created = (await callJson(
          `/api/v1/groups/${encodeURIComponent(groupId)}/sessions`,
          payload,
        )) as { sessionId?: string; _meta?: { linkedReadings?: number } };

        if (!created?.sessionId) {
          throw new Error(
            "Server belum mengonfirmasi sesi tersimpan. Muat ulang halaman sebelum mencoba lagi.",
          );
        }
        createdSessionId = created?.sessionId;
        linkedCount = created?._meta?.linkedReadings;
      }

      // 2. Foto tahap terangkai ke sesi ini (caption wajib).
      if (photos.length > 0) {
        const targetSessionId = mode === "edit" ? sessionId : createdSessionId;
        if (targetSessionId) {
          const form = new FormData();
          for (const f of photos) form.append("photos", f);
          form.append("captions", JSON.stringify(photoCaptions));
          form.append("sessionId", targetSessionId);
          const res = await apiFetch(
            `/api/v1/batches/${encodeURIComponent(batchId)}/photos`,
            {
              method: "POST",
              body: form,
            },
          );
          const body = await res.json().catch(() => ({}));
          if (!res.ok)
            throw new Error(
              body.error?.message ||
                `Gagal mengunggah foto (kode ${res.status}).`,
            );
        }
      }
      setSessionModal(null);
      if (mode === "edit") {
        notify(`Data tahap ${timepointCode} berhasil diperbarui.`);
      } else if (captureMode === "time_range") {
        if (linkedCount && linkedCount > 0) {
          notify(
            `Sesi ${timepointCode} berhasil dibuat dari rentang waktu (${durationMinutes} mnt). Sebanyak ${linkedCount} data sensor berhasil dikaitkan.`,
          );
        } else {
          notify(
            `Sesi ${timepointCode} berhasil dibuat (${durationMinutes} mnt), namun belum ada data sensor yang terekam pada jam tersebut.`,
          );
        }
        if (createdSessionId) {
          setResultModalSessionId(createdSessionId);
        }
      } else {
        notify(
          `Sesi ${timepointCode} berhasil dimulai (${durationMinutes} menit).`,
        );
        // Kalibrasi terpakai: tahap berikutnya wajib kalibrasi ulang, bukan
        // mewarisi hitungan yang sudah selesai dari tahap sebelumnya. Reset
        // dikirim ke server supaya perangkat lain ikut melihatnya.
        await resetCalibration(groupId);
      }
      refresh();
      return true;
    } catch (err) {
      // Sesi sudah tercipta: mengulang akan bentrok dengan timepoint yang sama,
      // jadi form ditutup dan galatnya (biasanya foto) tampil di halaman.
      if (createdSessionId) {
        setSessionModal(null);
        setError(err instanceof Error ? err.message : "Gagal menyimpan");
        if (captureMode !== "time_range") await resetCalibration(groupId);
        refresh();
        return "photos";
      }
      setSessionModal((m) =>
        m
          ? {
              ...m,
              err: err instanceof Error ? err.message : "Gagal menyimpan",
              busy: false,
            }
          : null,
      );
      return false;
    }
  };

  const handleComplete = async (s: SessionItem, isAuto = false) => {
    if (completingRef.current.has(s.sessionId)) return;
    completingRef.current.add(s.sessionId);

    if (!isAuto && !cleaning[s.sessionId]) {
      setError(
        "Bersihkan chamber alkohol 70% dulu (centang cleaning) sebelum complete",
      );
      completingRef.current.delete(s.sessionId);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await callJson(
        `/api/v1/sessions/${encodeURIComponent(s.sessionId)}/complete`,
        {
          cleaningDone: true,
        },
      );
      notify(
        isAuto
          ? `Pengujian ${s.timepointCode} telah selesai. Data berhasil direkam.`
          : `Sesi ${s.timepointCode} berhasil diselesaikan.`,
      );
      setResultModalSessionId(s.sessionId);
      refresh();
    } catch (err) {
      const reason = err instanceof Error ? err.message : "Gagal complete sesi";
      setError(isAuto ? `Sesi ${s.timepointCode} belum bisa diselesaikan otomatis: ${reason}` : reason);
    } finally {
      setBusy(false);
      completingRef.current.delete(s.sessionId);
    }
  };

  const handleCompleteRef = React.useRef(handleComplete);

  handleCompleteRef.current = handleComplete;

  // Monitor auto-complete saat countdown mencapai batas durasi
  useEffect(() => {
    if (!batch || !!batch.lockedAt) return;
    for (const g of batch.sampleGroups) {
      for (const s of g.sessions) {
        if (s.status === "open" && s.startedAtUtc) {
          const startedMs = new Date(s.startedAtUtc).getTime();
          const targetSeconds = s.durationSeconds ?? DEFAULT_DURATION_SECONDS;
          const elapsedSeconds = Math.floor((nowMs - startedMs) / 1000);
          if (elapsedSeconds >= targetSeconds) {
            void handleCompleteRef.current(s, true);
          }
        }
      }
    }
  }, [nowMs, batch]);
  return {
    tpSel,
    setTpSel,
    cleaning,
    setCleaning,
    chSel,
    setChSel,
    customTp,
    setCustomTp,
    confirmDeleteSession,
    setConfirmDeleteSession,
    deletingSession,
    setDeletingSession,
    resultModalSessionId,
    setResultModalSessionId,
    completingRef,
    sessionModal,
    setSessionModal,
    checkingData,
    setCheckingData,
    dataCheckResult,
    setDataCheckResult,
    usedCodes,
    modalGroupOf,
    handleReopen,
    suggestNext,
    handleCreateSession,
    handleDeleteSession,
    openSessionEdit,
    tahapOf,
    handleSessionModalSubmit,
    handleComplete,
    handleCompleteRef,
  };
}
