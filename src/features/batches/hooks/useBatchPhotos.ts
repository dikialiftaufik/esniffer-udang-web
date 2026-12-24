"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  MAX_PHOTO_CAPTION_LENGTH,
} from "../../../shared/dataset/dataset.ts";
import { chunkPhotos, pickUploadCandidates } from "../client/photo-queue.ts";
import type { PhotoCategory } from "../model/detail-view.ts";

interface Options {
  setError: React.Dispatch<React.SetStateAction<string | null>>;
  setBusy: React.Dispatch<React.SetStateAction<boolean>>;
  apiFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  batchId: string;
  notify: (text: string) => void;
  refresh: () => void;
}

export function useBatchPhotos({
  setError,
  setBusy,
  apiFetch,
  batchId,
  notify,
  refresh,
}: Options) {
  // Antrean unggah; pratinjaunya milik `BatchPhotoPicker`, yang dipasang ulang
  // lewat `queueKey` sesudah sebagian antrean terkirim.
  const [queue, setQueue] = useState<{ files: File[]; captions: string[] }>({
    files: [],
    captions: [],
  });
  const { files, captions: fileCaptions } = queue;
  const [queueKey, setQueueKey] = useState(0);

  // Daftar terbaru untuk dibaca sesudah unggahan: foto bisa dihapus selagi terkirim.
  const latest = useRef(queue);
  useEffect(() => {
    latest.current = queue;
  });

  const [captionEdits, setCaptionEdits] = useState<Record<string, string>>({});

  const [savingCaption, setSavingCaption] = useState<string | null>(null);

  const [confirmPhoto, setConfirmPhoto] = useState<{
    message: string;
    photoUrl: string;
  } | null>(null);

  // Kategori tiap foto antrean; disimpan di sini agar bertahan saat pindah tab.
  const [photoCategories, setPhotoCategories] = useState(() => new Map<File, PhotoCategory>());

  /**
   * Unggah semua foto yang keterangannya sudah terisi, dikelompokkan per grup
   * tujuan. Foto tanpa keterangan TIDAK ikut dikirim dan tetap di daftar.
   */
  const handleUpload = async (groupIdOf: (file: File) => string | undefined) => {
    const ready = pickUploadCandidates(files, fileCaptions);
    const tooLong = ready.find(
      (item) => item.caption.length > MAX_PHOTO_CAPTION_LENGTH,
    );
    if (tooLong) {
      setError(
        `Keterangan foto ke-${tooLong.index + 1} maksimal ${MAX_PHOTO_CAPTION_LENGTH} karakter.`,
      );
      return;
    }
    if (ready.length === 0) {
      setError("Isi keterangan minimal satu foto. Foto yang keterangannya masih kosong tetap menunggu di daftar.");
      return;
    }
    setBusy(true);
    setError(null);
    const uploaded = new Set<File>();
    // Hanya yang terkirim yang dilepas dari daftar; sisanya tetap menunggu.
    const release = () => {
      if (uploaded.size === 0) return;
      // Posisi dihitung dari daftar sekarang, bukan dari posisi saat unggah dimulai.
      const current = latest.current;
      const keep = (_: unknown, i: number) => !uploaded.has(current.files[i]);
      setQueue({
        files: current.files.filter(keep),
        captions: current.captions.filter(keep),
      });
      setQueueKey((key) => key + 1);
      refresh();
    };
    try {
      // Satu permintaan hanya punya satu grup, jadi foto dipisah per tujuan.
      const byGroup = new Map<string | undefined, typeof ready>();
      for (const item of ready) {
        const groupId = groupIdOf(item.file);
        byGroup.set(groupId, [...(byGroup.get(groupId) ?? []), item]);
      }
      const requests = [...byGroup].flatMap(([groupId, items]) =>
        chunkPhotos(items).map((chunk) => ({ groupId, chunk })),
      );
      for (const { groupId, chunk } of requests) {
        const form = new FormData();
        for (const item of chunk) form.append("photos", item.file);
        form.append(
          "captions",
          JSON.stringify(chunk.map((item) => item.caption)),
        );
        // Foto pengujian menempel ke grup suhunya; tanpa grup = foto perjalanan.
        if (groupId) form.append("groupId", groupId);
        const res = await apiFetch(
          `/api/v1/batches/${encodeURIComponent(batchId)}/photos`,
          {
            method: "POST",
            body: form,
          },
        );
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            body.error?.message ||
              `Gagal mengunggah foto (kode ${res.status}). Periksa koneksi lalu coba lagi.`,
          );
        }
        for (const item of chunk) uploaded.add(item.file);
      }
      const waiting = latest.current.files.filter((file) => !uploaded.has(file)).length;
      release();
      notify(
        waiting > 0
          ? `${ready.length} foto terunggah. ${waiting} foto menunggu keterangan dan tetap di daftar.`
          : `Berhasil mengunggah ${ready.length} foto.`,
      );
    } catch (err) {
      release();
      setError(err instanceof Error ? err.message : "Gagal upload foto");
    } finally {
      setBusy(false);
    }
  };

  /** Foto di daftar yang captionnya sudah terisi — siap diunggah. */
  const photoReadyCount = files.filter(
    (_, i) => (fileCaptions[i] ?? "").trim() !== "",
  ).length;

  const handleSaveCaption = async (photoUrl: string) => {
    const caption = (captionEdits[photoUrl] ?? "").trim();
    if (caption === "" || caption.length > MAX_PHOTO_CAPTION_LENGTH) {
      setError(
        `Keterangan foto wajib diisi (maks ${MAX_PHOTO_CAPTION_LENGTH} karakter).`,
      );
      return;
    }
    setSavingCaption(photoUrl);
    setError(null);
    try {
      const res = await apiFetch(
        `/api/v1/batches/${encodeURIComponent(batchId)}/photos`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ photos: [{ url: photoUrl, caption }] }),
        },
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          body.error?.message ||
            `Gagal menyimpan keterangan foto (kode ${res.status}). Periksa koneksi lalu coba lagi.`,
        );
      }
      notify("Keterangan foto berhasil disimpan.");
      setCaptionEdits((prev) => {
        const next = { ...prev };
        delete next[photoUrl];
        return next;
      });
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan keterangan foto");
    } finally {
      setSavingCaption(null);
    }
  };

  const handleDeletePhoto = async (photoUrl: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch(
        `/api/v1/batches/${encodeURIComponent(batchId)}/photos`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ photoUrls: [photoUrl] }),
        },
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          body.error?.message ||
            `Gagal menghapus foto (kode ${res.status}). Periksa koneksi lalu coba lagi.`,
        );
      }
      refresh();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus foto");
      return false;
    } finally {
      setBusy(false);
    }
  };
  return {
    files,
    fileCaptions,
    queueKey,
    setQueue,
    captionEdits,
    setCaptionEdits,
    savingCaption,
    setSavingCaption,
    confirmPhoto,
    setConfirmPhoto,
    handleUpload,
    photoCategories,
    setPhotoCategories,
    photoReadyCount,
    handleSaveCaption,
    handleDeletePhoto,
  };
}
