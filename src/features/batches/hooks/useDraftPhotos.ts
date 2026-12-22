"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ApiFetch } from "../client/batch-draft.ts";
import { deleteDraftPhoto, fetchDraftPhoto, uploadDraftPhoto } from "../client/draft-photos.ts";

interface Options {
  apiFetch: ApiFetch;
  /** Draf yang sedang diedit; foto baru diunggah setelah drafnya ada. */
  draftId: string | null;
  /** Semua berkas yang sedang dipilih di tahap 1–3. */
  files: File[];
  paused: boolean;
  onStored: () => void;
  onFailed: (message: string) => void;
}

/**
 * Menyamakan foto di server dengan yang dipilih di form: berkas baru diunggah,
 * berkas yang dibuang dihapus. Id-nya ikut payload draf, sehingga foto dan
 * caption tersimpan dalam satu penulisan.
 */
export function useDraftPhotos({ apiFetch, draftId, files, paused, onStored, onFailed }: Options) {
  const stored = useRef(new Map<File, { draftId: string; id: string }>());
  const busy = useRef(new Set<File>());
  const failed = useRef(new Set<File>());
  const latest = useRef({ files, draftId });
  // Efek ini harus mendahului efek sinkronisasi di bawah.
  useEffect(() => {
    latest.current = { files, draftId };
  });
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    for (const [file, photo] of stored.current) {
      if (files.includes(file)) continue;
      stored.current.delete(file);
      void deleteDraftPhoto(apiFetch, photo.draftId, photo.id).catch(() => {});
    }
    if (!draftId || paused) return;
    for (const file of files) {
      if (stored.current.has(file) || busy.current.has(file) || failed.current.has(file)) continue;
      busy.current.add(file);
      uploadDraftPhoto(apiFetch, draftId, file)
        .then((id) => {
          // Keburu dibuang atau pindah draf: berkasnya tidak dirujuk siapa pun.
          if (latest.current.draftId !== draftId || !latest.current.files.includes(file)) {
            void deleteDraftPhoto(apiFetch, draftId, id).catch(() => {});
            return;
          }
          stored.current.set(file, { draftId, id });
          onStored();
          setRevision((v) => v + 1);
        })
        .catch((err) => {
          failed.current.add(file);
          onFailed(err instanceof Error ? err.message : "Foto gagal disimpan ke draf.");
        })
        .finally(() => busy.current.delete(file));
    }
  });

  /** Id sejajar daftar berkas; berkas yang belum terunggah diberi "". */
  const idsFor = useCallback((list: File[]) => list.map((file) => stored.current.get(file)?.id ?? ""), []);

  /** Lepaskan catatan tanpa menghapus apa pun di server (isian baru). */
  const forget = useCallback(() => {
    stored.current.clear();
    failed.current.clear();
  }, []);

  /** Mengunduh foto draf tanpa mengubah catatan; form masih memegang yang lama. */
  const restore = useCallback(
    async (id: string, photoIds: string[]) => {
      const loaded = new Map<string, File>();
      await Promise.all(
        photoIds.filter(Boolean).map(async (photoId) => {
          const file = await fetchDraftPhoto(apiFetch, id, photoId);
          if (file) loaded.set(photoId, file);
        }),
      );
      return loaded;
    },
    [apiFetch],
  );

  /** Ganti catatan ke draf yang dilanjutkan, sekali jalan dengan pergantian form. */
  const adopt = useCallback(
    (id: string, loaded: Map<string, File>) => {
      forget();
      for (const [photoId, file] of loaded) stored.current.set(file, { draftId: id, id: photoId });
    },
    [forget],
  );

  /** Setelah foto diunggah ke kelompok, salinan di draf tidak diperlukan lagi. */
  const discardAll = useCallback(() => {
    for (const photo of stored.current.values())
      void deleteDraftPhoto(apiFetch, photo.draftId, photo.id).catch(() => {});
    stored.current.clear();
  }, [apiFetch]);

  const retryFailed = useCallback(() => {
    failed.current.clear();
    setRevision((v) => v + 1);
  }, []);

  return { revision, idsFor, forget, restore, adopt, discardAll, retryFailed };
}
