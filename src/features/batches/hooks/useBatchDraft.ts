"use client";

import type { Dispatch, SetStateAction } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  DraftConflictError,
  createDraft,
  discardDraft,
  listDrafts,
  updateDraft,
  type ApiFetch,
  type DraftRecord,
} from "../client/batch-draft.ts";
import { type PhotoGroup } from "../components/BatchPhotoPicker";
import { type WizardErrors } from "../model/batch-wizard.ts";
import {
  defaults,
  stringArray,
  valuesFromPayload,
  valuesToPayload,
  type FormValues,
} from "../model/wizard-state.ts";
interface Options {
  apiFetch: ApiFetch;
  createdBatchId: string | null;
  values: FormValues;
  departurePhotos: PhotoGroup;
  batchPhotos: PhotoGroup;
  groupPhotos: PhotoGroup;
  step: number;
  setValues: Dispatch<SetStateAction<FormValues>>;
  setStep: Dispatch<SetStateAction<number>>;
  setErrors: Dispatch<SetStateAction<WizardErrors>>;
  setError: Dispatch<SetStateAction<string>>;
  setPhotoKey: Dispatch<SetStateAction<number>>;
  setDeparturePhotos: Dispatch<SetStateAction<PhotoGroup>>;
  setBatchPhotos: Dispatch<SetStateAction<PhotoGroup>>;
  setGroupPhotos: Dispatch<SetStateAction<PhotoGroup>>;
}
export function useBatchDraft({
  apiFetch,
  createdBatchId,
  values,
  departurePhotos,
  batchPhotos,
  groupPhotos,
  step,
  setValues,
  setStep,
  setErrors,
  setError,
  setPhotoKey,
  setDeparturePhotos,
  setBatchPhotos,
  setGroupPhotos,
}: Options) {
  // Draf di server: daftar draf terbuka akun ini (dibuat operator/perangkat
  // mana pun) + draf yang sedang diedit di sini beserta nomor versinya.
  const [drafts, setDrafts] = useState<DraftRecord[] | null>(null);

  const [activeDraft, setActiveDraft] = useState<DraftRecord | null>(null);

  const [draftState, setDraftState] = useState<
    "idle" | "saving" | "saved" | "conflict" | "error"
  >("idle");

  const [draftNote, setDraftNote] = useState<string | null>(null);

  const dirty = useRef(false);

  const savingDraft = useRef(false);

  // Muat daftar draf sekali saat halaman dibuka.
  useEffect(() => {
    let alive = true;
    listDrafts(apiFetch)
      .then((rows) => {
        if (alive) setDrafts(rows);
      })
      .catch(() => {
        if (alive) setDrafts([]);
      });
    return () => {
      alive = false;
    };
  }, [apiFetch]);

  /**
   * Menyimpan draf (dibuat saat isian pertama berubah, lalu diperbarui dengan
   * optimistis memakai versi terakhir). `dirty` dimatikan setelah berhasil,
   * jadi tidak ada penyimpanan berulang tanpa perubahan.
   */
  const flushDraft = useCallback(async () => {
    if (
      !dirty.current ||
      createdBatchId ||
      savingDraft.current ||
      draftState === "conflict"
    )
      return;
    savingDraft.current = true;
    setDraftState("saving");
    try {
      const payload = valuesToPayload(
        values,
        batchPhotos.captions,
        groupPhotos.captions,
        departurePhotos.captions,
      );
      const saved = activeDraft
        ? await updateDraft(apiFetch, activeDraft.id, {
            payload,
            step,
            version: activeDraft.version,
          })
        : await createDraft(apiFetch, payload, step);
      dirty.current = false;
      setActiveDraft(saved);
      setDraftState("saved");
      setDraftNote(null);
      setDrafts((prev) => {
        const rest = (prev ?? []).filter((row) => row.id !== saved.id);
        return [saved, ...rest];
      });
    } catch (err) {
      if (err instanceof DraftConflictError) {
        setDraftState("conflict");
        setDraftNote(
          `Draf sudah diperbarui di perangkat lain (${err.ownerOperator ?? "operator lain"} · ${err.ownerDevice ?? "perangkat lain"}). ` +
            "Muat versi terbaru atau buang perubahan di sini — perubahan tidak ditimpa otomatis.",
        );
      } else {
        setDraftState("error");
        setDraftNote(
          err instanceof Error ? err.message : "Gagal menyimpan draf.",
        );
      }
    } finally {
      savingDraft.current = false;
    }
  }, [
    activeDraft,
    apiFetch,
    batchPhotos.captions,
    createdBatchId,
    departurePhotos.captions,
    draftState,
    groupPhotos.captions,
    step,
    values,
  ]);

  useEffect(() => {
    if (!dirty.current || createdBatchId) return;
    const timer = setTimeout(() => {
      void flushDraft();
    }, 800);
    return () => clearTimeout(timer);
  }, [
    values,
    step,
    createdBatchId,
    departurePhotos.captions,
    batchPhotos.captions,
    groupPhotos.captions,
    flushDraft,
  ]);

  /** Tandai ada isian yang belum tersimpan sebagai draf. */
  const markDirty = () => {
    dirty.current = true;
  };

  /** Simpan ulang setelah gagal, sekalipun tidak ada ketikan baru. */
  const retry = () => {
    dirty.current = true;
    void flushDraft();
  };

  /** Melanjutkan draf yang sudah ada (dari perangkat ini maupun perangkat lain). */
  const resumeDraft = (record: DraftRecord) => {
    setActiveDraft(record);
    setValues(valuesFromPayload(record.payload));
    setStep(Math.min(2, Math.max(0, record.step)));
    setErrors({});
    setError("");
    dirty.current = false;
    setDraftState("idle");
    setDraftNote(null);
    setPhotoKey((v) => v + 1);
    setDeparturePhotos({
      files: [],
      captions: stringArray(record.payload.departureCaptions),
    });
    setBatchPhotos({
      files: [],
      captions: stringArray(record.payload.batchCaptions),
    });
    setGroupPhotos({
      files: [],
      captions: stringArray(record.payload.groupingCaptions),
    });
  };

  /** Mulai isian kosong; draf lama tetap tersimpan sampai dibuang. */
  const startFresh = () => {
    setActiveDraft(null);
    setValues(defaults());
    setStep(0);
    setErrors({});
    setError("");
    dirty.current = false;
    setDraftState("idle");
    setDraftNote(null);
    setPhotoKey((v) => v + 1);
    setDeparturePhotos({ files: [], captions: [] });
    setBatchPhotos({ files: [], captions: [] });
    setGroupPhotos({ files: [], captions: [] });
  };

  const discard = async (record: DraftRecord | null) => {
    if (record) {
      try {
        await discardDraft(apiFetch, record.id);
      } catch {
        // Draf mungkin sudah dibuang perangkat lain; lanjutkan saja.
      }
      setDrafts((prev) => (prev ?? []).filter((row) => row.id !== record.id));
    }
    if (!record || record.id === activeDraft?.id) startFresh();
  };

  /** Mengambil versi terbaru draf dari server setelah konflik versi. */
  const reloadDraft = async () => {
    if (!activeDraft) return;
    try {
      const rows = await listDrafts(apiFetch);
      setDrafts(rows);
      const fresh = rows.find((row) => row.id === activeDraft.id);
      if (fresh) resumeDraft(fresh);
      else {
        setDraftState("error");
        setDraftNote(
          "Draf ini sudah tidak ada — mungkin sudah menjadi batch atau dibuang di perangkat lain.",
        );
      }
    } catch (err) {
      setDraftNote(
        err instanceof Error ? err.message : "Gagal memuat draf terbaru.",
      );
    }
  };
  return {
    drafts,
    setDrafts,
    activeDraft,
    setActiveDraft,
    draftState,
    setDraftState,
    draftNote,
    setDraftNote,
    dirty,
    savingDraft,
    flushDraft,
    retry,
    markDirty,
    resumeDraft,
    startFresh,
    discard,
    reloadDraft,
  };
}
