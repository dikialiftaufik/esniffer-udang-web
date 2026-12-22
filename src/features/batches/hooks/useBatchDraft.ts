"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  DraftConflictError,
  createDraft,
  discardDraft,
  listDrafts,
  updateDraft,
  type DraftRecord,
} from "../client/batch-draft.ts";
import { pairDraftPhotos } from "../client/draft-photos.ts";
import { useDraftPhotos } from "./useDraftPhotos.ts";
import {
  defaults,
  stringArray,
  valuesFromPayload,
  valuesToPayload,
} from "../model/wizard-state.ts";
import type { BatchDraftOptions } from "./batch-draft-options.ts";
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
}: BatchDraftOptions) {
  // Draf di server: daftar draf terbuka akun ini (dibuat operator/perangkat
  // mana pun) + draf yang sedang diedit di sini beserta nomor versinya.
  const [drafts, setDrafts] = useState<DraftRecord[] | null>(null);

  const [activeDraft, setActiveDraft] = useState<DraftRecord | null>(null);

  const [draftState, setDraftState] = useState<
    "idle" | "saving" | "saved" | "conflict" | "error"
  >("idle");

  const [draftNote, setDraftNote] = useState<string | null>(null);

  /** Draf yang fotonya sedang diunduh sebelum dilanjutkan. */
  const [resuming, setResuming] = useState<string | null>(null);

  const dirty = useRef(false);

  const savingDraft = useRef(false);

  const photos = useDraftPhotos({
    apiFetch,
    draftId: activeDraft?.id ?? null,
    files: [...departurePhotos.files, ...batchPhotos.files, ...groupPhotos.files],
    paused: Boolean(createdBatchId),
    onStored: () => {
      dirty.current = true;
    },
    onFailed: (message) => {
      setDraftState("error");
      setDraftNote(message);
    },
  });
  const { idsFor, revision } = photos;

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
    // Ditandai bersih sebelum permintaan: perubahan selama menyimpan (mis. foto
    // selesai diunggah) harus tetap tercatat belum tersimpan.
    dirty.current = false;
    setDraftState("saving");
    try {
      const payload = valuesToPayload(
        values,
        batchPhotos.captions,
        groupPhotos.captions,
        departurePhotos.captions,
        {
          departure: idsFor(departurePhotos.files),
          batch: idsFor(batchPhotos.files),
          grouping: idsFor(groupPhotos.files),
        },
      );
      const saved = activeDraft
        ? await updateDraft(apiFetch, activeDraft.id, {
            payload,
            step,
            version: activeDraft.version,
          })
        : await createDraft(apiFetch, payload, step);
      setActiveDraft(saved);
      setDraftState("saved");
      setDraftNote(null);
      setDrafts((prev) => {
        const rest = (prev ?? []).filter((row) => row.id !== saved.id);
        return [saved, ...rest];
      });
    } catch (err) {
      dirty.current = true;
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
    batchPhotos,
    createdBatchId,
    departurePhotos,
    draftState,
    groupPhotos,
    idsFor,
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
    revision,
    flushDraft,
  ]);

  /** Tandai ada isian yang belum tersimpan sebagai draf. */
  const markDirty = () => {
    dirty.current = true;
  };

  /** Simpan ulang setelah gagal, sekalipun tidak ada ketikan baru. */
  const retry = () => {
    dirty.current = true;
    photos.retryFailed();
    void flushDraft();
  };

  /** Melanjutkan draf yang sudah ada (dari perangkat ini maupun perangkat lain). */
  const resumeDraft = async (record: DraftRecord) => {
    const { payload } = record;
    const ids = {
      departure: stringArray(payload.departurePhotoIds),
      batch: stringArray(payload.batchPhotoIds),
      grouping: stringArray(payload.groupingPhotoIds),
    };
    // Foto diunduh dulu agar form berganti sekaligus, tanpa sela untuk diketik.
    setResuming(record.id);
    const loaded = await photos.restore(record.id, [...ids.departure, ...ids.batch, ...ids.grouping]);
    setResuming(null);
    photos.adopt(record.id, loaded);
    setActiveDraft(record);
    setValues(valuesFromPayload(payload));
    setStep(Math.min(2, Math.max(0, record.step)));
    setErrors({});
    setError("");
    dirty.current = false;
    setDraftState("idle");
    setDraftNote(null);
    setPhotoKey((v) => v + 1);
    setDeparturePhotos(pairDraftPhotos(stringArray(payload.departureCaptions), ids.departure, loaded));
    setBatchPhotos(pairDraftPhotos(stringArray(payload.batchCaptions), ids.batch, loaded));
    setGroupPhotos(pairDraftPhotos(stringArray(payload.groupingCaptions), ids.grouping, loaded));
  };

  /** Mulai isian kosong; draf lama tetap tersimpan sampai dibuang. */
  const startFresh = () => {
    photos.forget();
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
        // Galat diabaikan hanya bila draf memang sudah tidak ada (dihapus perangkat lain).
        const rows = await listDrafts(apiFetch).catch(() => null);
        if (!rows || rows.some((row) => row.id === record.id)) return false;
      }
      setDrafts((prev) => (prev ?? []).filter((row) => row.id !== record.id));
    }
    if (!record || record.id === activeDraft?.id) startFresh();
    return true;
  };

  /** Mengambil versi terbaru draf dari server setelah konflik versi. */
  const reloadDraft = async () => {
    if (!activeDraft) return;
    try {
      const rows = await listDrafts(apiFetch);
      setDrafts(rows);
      const fresh = rows.find((row) => row.id === activeDraft.id);
      if (fresh) await resumeDraft(fresh);
      else {
        setDraftState("error");
        setDraftNote(
          "Draf ini sudah tidak ada — mungkin sudah menjadi batch atau dihapus di perangkat lain.",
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
    resuming,
    startFresh,
    discard,
    reloadDraft,
    discardPhotos: photos.discardAll,
  };
}
