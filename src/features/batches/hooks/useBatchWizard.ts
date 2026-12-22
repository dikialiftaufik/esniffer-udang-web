"use client";

import { useState } from "react";
import { MAX_PHOTO_CAPTION_LENGTH } from "../../../shared/dataset/dataset.ts";
import { consumeDraft, type ApiFetch } from "../client/batch-draft.ts";
import type { PhotoGroup } from "../components/BatchPhotoPicker";
import { toBatchPayload } from "../model/batch-payload.ts";
import {
  shrimpRowCount,
  stepOfField,
  validateStepA,
  validateStepB,
  validateStepC,
  type WizardErrors,
} from "../model/batch-wizard.ts";
import { defaults, padRows, type FormValues } from "../model/wizard-state.ts";
import { useBatchDraft } from "./useBatchDraft.ts";

/** Satu kotak foto per tahap 1–3; semuanya diunggah ke endpoint foto batch. */
export const PHOTO_KEYS = ["departurePhotos", "photos", "groupingPhotos"] as const;
export type PhotoKey = (typeof PHOTO_KEYS)[number];
type Photos = Record<PhotoKey, PhotoGroup>;

const empty = (): PhotoGroup => ({ files: [], captions: [] });
const noPhotos = (): Photos => ({ departurePhotos: empty(), photos: empty(), groupingPhotos: empty() });

const VALIDATORS = [validateStepA, validateStepB, validateStepC];

export function useBatchWizard(
  apiFetch: ApiFetch,
  onSaved: (batchId: string) => void,
  /** Kelompok yang sudah tersimpan (`?batch=`): langsung ke tahap pengujian. */
  savedBatchId: string | null = null,
) {
  const [values, setValues] = useState<FormValues>(defaults);
  const [step, setStep] = useState(savedBatchId ? 3 : 0);
  const [errors, setErrors] = useState<WizardErrors>({});
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [createdBatchId, setCreatedBatchId] = useState<string | null>(savedBatchId);
  const [files, setFiles] = useState<Photos>(noPhotos);
  const [uploaded, setUploaded] = useState<PhotoKey[]>([]);
  const [photoKey, setPhotoKey] = useState(0);

  const setPhoto = (key: PhotoKey) => (next: PhotoGroup | ((previous: PhotoGroup) => PhotoGroup)) =>
    setFiles((all) => ({ ...all, [key]: typeof next === "function" ? next(all[key]) : next }));

  const draft = useBatchDraft({
    apiFetch,
    createdBatchId,
    values,
    departurePhotos: files.departurePhotos,
    batchPhotos: files.photos,
    groupPhotos: files.groupingPhotos,
    step: Math.min(step, 2),
    setValues,
    setStep,
    setErrors,
    setError,
    setPhotoKey,
    setDeparturePhotos: setPhoto("departurePhotos"),
    setBatchPhotos: setPhoto("photos"),
    setGroupPhotos: setPhoto("groupingPhotos"),
  });
  const { markDirty, activeDraft } = draft;

  const drop = (keys: string[]) =>
    setErrors((previous) => Object.fromEntries(Object.entries(previous).filter(([key]) => !keys.includes(key))));

  const change = (patch: Partial<FormValues>) => {
    markDirty();
    setValues((v) => ({ ...v, ...patch }));
    drop(Object.keys(patch));
  };

  /**
   * Jumlah ekor menentukan banyaknya baris pengukuran yang dipakai. Dipanggil
   * tiap ketikan ("10" lewat "1"), jadi daftar hanya boleh bertambah: baris di
   * atas jumlah saat ini disimpan, tapi tidak dirender maupun dikirim.
   */
  const setCount = (value: string) => {
    markDirty();
    setValues((v) => {
      const count = shrimpRowCount(value);
      return count === 0
        ? { ...v, shrimpCount: value }
        : {
            ...v,
            shrimpCount: value,
            shrimpTemperatures: padRows(v.shrimpTemperatures, count),
            shrimpLengths: padRows(v.shrimpLengths, count),
          };
    });
    drop(["shrimpCount"]);
  };

  /** Satu baris pengukuran berubah: simpan nilainya dan hapus error baris itu saja. */
  const setRow = (index: number, patch: { temperature?: string; length?: string; visual?: string }) => {
    markDirty();
    const set = (rows: readonly string[], value: string | undefined) => {
      if (value === undefined) return [...rows];
      const next = padRows(rows, index + 1);
      next[index] = value;
      return next;
    };
    setValues((v) => ({
      ...v,
      shrimpTemperatures: set(v.shrimpTemperatures, patch.temperature),
      shrimpLengths: set(v.shrimpLengths, patch.length),
      shrimpVisuals: set(v.shrimpVisuals, patch.visual),
    }));
    const names = { temperature: "shrimpTemp", length: "shrimpLength", visual: "shrimpVisual" };
    drop(Object.keys(patch).map((key) => `${names[key as keyof typeof names]}-${index + 1}`));
  };

  const validate = (upTo: number): WizardErrors => {
    const found: WizardErrors = Object.assign({}, ...VALIDATORS.slice(0, upTo + 1).map((run) => run(values)));
    PHOTO_KEYS.slice(0, upTo + 1).forEach((key) => {
      const { files: chosen, captions } = files[key];
      if (chosen.some((_, i) => !captions[i]?.trim() || captions[i].trim().length > MAX_PHOTO_CAPTION_LENGTH))
        found[key] = "Setiap foto wajib memiliki caption maksimal 140 karakter.";
    });
    return found;
  };

  const showErrors = (next: WizardErrors) => {
    setErrors(next);
    const first = Object.keys(next)[0];
    setStep(stepOfField(first));
    requestAnimationFrame(() => document.getElementById(first)?.focus());
  };

  /** Pindah tahap; maju hanya bila tahap-tahap sebelumnya sah. */
  const goTo = (next: number) => {
    if (next > step) {
      const found = validate(next - 1);
      if (Object.keys(found).length) return showErrors(found);
    }
    setErrors({});
    setStep(next);
  };

  const upload = async (batchId: string, selection: PhotoGroup) => {
    const form = new FormData();
    selection.files.forEach((file) => form.append("photos", file));
    // Caption draf yang belum punya foto tidak ikut: server meminta satu per file.
    form.append("captions", JSON.stringify(selection.captions.slice(0, selection.files.length)));
    const res = await apiFetch(`/api/v1/batches/${encodeURIComponent(batchId)}/photos`, {
      method: "POST",
      body: form,
    });
    const body = await res.json();
    if (!res.ok) throw new Error(body.error?.message ?? "Unggah foto gagal. Coba lagi untuk melanjutkan.");
  };

  const save = async () => {
    const found = validate(2);
    if (Object.keys(found).length) return showErrors(found);
    setSubmitting(true);
    setError("");
    try {
      let batchId = createdBatchId;
      if (!batchId) {
        const res = await apiFetch("/api/v1/batches", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(toBatchPayload(values)),
        });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error?.message ?? "Gagal menyimpan batch.");
        batchId = body.data.batchId as string;
        setCreatedBatchId(batchId);
        // Draf menjadi batch: ditandai, bukan dihapus, supaya rantai
        // "draf → batch" tetap bisa ditelusuri.
        if (activeDraft) void consumeDraft(apiFetch, activeDraft.id, batchId).catch(() => {});
      }
      const done = [...uploaded];
      for (const key of PHOTO_KEYS) {
        if (done.includes(key) || !files[key].files.length) continue;
        await upload(batchId, files[key]);
        done.push(key);
        setUploaded([...done]);
      }
      setStep(3);
      onSaved(batchId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan.");
    } finally {
      setSubmitting(false);
    }
  };

  /** "Simpan & lanjut": tahap 1–2 hanya maju, tahap 3 menyimpan kelompok. */
  const submitStage = async () => {
    if (submitting) return;
    if (step < 2) return goTo(step + 1);
    await save();
  };

  const photos = (key: PhotoKey) => ({
    key: `${key}-${photoKey}`,
    initialCaptions: files[key].captions,
    error: errors[key],
    onChange: (next: PhotoGroup) => {
      markDirty();
      setPhoto(key)(next);
      drop([key]);
    },
  });

  return { values, step, setStep, errors, error, submitting, createdBatchId, change, setCount, setRow, goTo, submitStage, photos, draft };
}
