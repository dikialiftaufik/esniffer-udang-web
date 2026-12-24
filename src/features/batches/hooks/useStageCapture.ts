"use client";

import { useState } from "react";
import { wibDateTimeLocal } from "../../../shared/dataset/dataset.ts";
import type { AuthUser } from "../../auth/client/AuthProvider";
import type { ApiFetch } from "../client/batch-draft.ts";
import { setResultFlash } from "../client/result-flash.ts";
import { nextTimepoint, usedCodes } from "../model/detail-view.ts";
import { toSessionForm, type TestForm } from "../model/wizard-testing.ts";
import type { GroupItem } from "../model/view-types.ts";
import { useWizardTesting } from "./useWizardTesting.ts";

const stageOf = (group: GroupItem) => group.sessions.length + 1;

/** Data dan aksi halaman Ambil data: tahap berikutnya satu grup. */
export function useStageCapture(
  apiFetch: ApiFetch,
  user: AuthUser | null,
  batchId: string,
  kelompok: "sr" | "sd",
  options: { mode?: TestForm["captureMode"]; navigate?: (url: string) => void } = {},
) {
  const detail = `/batches/${encodeURIComponent(batchId)}`;
  const go = (url: string, message?: string) => {
    if (message) setResultFlash(message);
    options.navigate?.(url);
  };
  const testing = useWizardTesting(apiFetch, user, batchId, {
    stageFor: stageOf,
    notify: setResultFlash,
    openResult: (id, message) => go(`${detail}/sessions/${encodeURIComponent(id)}`, message),
    openEdit: (id, message) => go(`${detail}/sessions/${encodeURIComponent(id)}/edit`, message),
  });
  const [mode, setMode] = useState<TestForm["captureMode"]>(options.mode ?? "live");
  const [picked, setTimepointCode] = useState("");
  const [customCode, setCustomCode] = useState("");
  const [room, setRoom] = useState("");
  const [defaultStart] = useState(() => wibDateTimeLocal(new Date(Date.now() - 15 * 60_000)));
  const [localError, setLocalError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [saved, setSaved] = useState(false);

  const group = testing.groupFor(kelompok === "sd" ? "cold" : "room_temp");
  const stage = group ? stageOf(group) : 1;
  const stored = group ? testing.formFor(group) : null;
  const form: TestForm | null = stored && {
    ...stored,
    captureMode: mode,
    startTimeWib: stored.startTimeWib || defaultStart,
  };
  const timepointCode = picked || (group ? nextTimepoint(group) : "");
  // Rekam langsung terikat ruang yang dikalibrasi; rentang waktu boleh memilih ruang lain.
  const chamberId =
    mode === "time_range"
      ? room || group?.chamberId || (testing.chambers.length === 1 ? testing.chambers[0].id : "")
      : (group?.chamberId ?? "");
  const running = Boolean(group?.sessions.some((s) => s.status === "open"));
  const calibrated = group ? testing.prepFor(group).sessionEnabled : false;
  const locked = mode === "live" && (!calibrated || running);

  const change = (patch: (form: TestForm) => Partial<TestForm>) => {
    // Selagi terkirim isian dibekukan: perubahan akan membuang status kirimnya.
    if (!group || !form || testing.saving || saved) return;
    setTouched(true);
    setLocalError(null);
    const { captureMode } = patch(form);
    if (captureMode) setMode(captureMode);
    testing.changeForm(group, (latest) =>
      patch({ ...latest, captureMode: mode, startTimeWib: latest.startTimeWib || defaultStart }),
    );
  };

  const chooseRoom = (id: string) => {
    setRoom(id);
    // Hasil pemeriksaan data milik ruang sebelumnya tidak berlaku lagi.
    change(() => ({}));
  };

  const submit = async (): Promise<"saved" | "locked" | "failed"> => {
    if (!group || !form || group.endedAtUtc || locked || user?.role !== "ADMIN") return "locked";
    const fail = (message: string) => {
      setLocalError(message);
      return "failed" as const;
    };
    const code = timepointCode === "CUSTOM" ? customCode.trim().toUpperCase() : timepointCode;
    if (!/^(H|D)[0-9]+$/.test(code))
      return fail("Format timepoint kustom harus diawali H (jam) atau D (hari) diikuti angka, misal H3 atau D15");
    if (usedCodes(group).has(code))
      return fail(`Timepoint ${code} sudah digunakan dalam grup ini. Gunakan kode timepoint yang lain.`);
    if (!chamberId) return fail("Pilih ruang deteksi sebelum mengambil data.");
    setLocalError(null);
    const result = await testing.save(toSessionForm(form, group, chamberId, code));
    // Foto gagal pun sesinya sudah tercipta: tombol tidak boleh membuat yang kedua.
    if (result !== false) setSaved(true);
    if (result !== true) return "failed";
    // Rentang waktu sudah membuka halaman Hasil lewat `openResult`.
    if (form.captureMode === "live") go(`${detail}?tab=${kelompok}`);
    return "saved";
  };

  return {
    ...testing,
    group,
    form,
    stage,
    timepointCode,
    setTimepointCode: (code: string) => {
      setTouched(true);
      setLocalError(null);
      setTimepointCode(code);
    },
    customCode,
    setCustomCode: (code: string) => {
      setTouched(true);
      setLocalError(null);
      setCustomCode(code);
    },
    chamberId,
    chooseRoom,
    running,
    calibrated,
    locked,
    dirty: touched && !saved,
    saved,
    formError: localError ?? testing.formError,
    change,
    /** Periksa rentang yang tampil, termasuk waktu mulai bawaan. */
    check: async () => {
      if (group && form) await testing.checkData(group, chamberId, form.startTimeWib);
    },
    submit,
  };
}
