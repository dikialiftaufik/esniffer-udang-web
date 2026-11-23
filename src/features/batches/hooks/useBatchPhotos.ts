"use client";

import React, { useState } from "react";
import {
  MAX_PHOTO_CAPTION_LENGTH,
  PHOTO_MAX_BYTES,
  formatPhotoSize,
  isPhotoFile,
  isPhotoTooLarge,
} from "../../../shared/dataset/dataset.ts";
import { pickUploadCandidates } from "../client/photo-queue.ts";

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
  const [files, setFiles] = useState<File[]>([]);

  const [filePreviews, setFilePreviews] = useState<string[]>([]);

  const [fileCaptions, setFileCaptions] = useState<string[]>([]);

  const [captionEdits, setCaptionEdits] = useState<Record<string, string>>({});

  const [savingCaption, setSavingCaption] = useState<string | null>(null);

  const [confirmPhoto, setConfirmPhoto] = useState<{
    message: string;
    photoUrl: string;
  } | null>(null);

  // Penampil foto tahap: gambar + caption per sesi (tabel riwayat).
  const [photoViewer, setPhotoViewer] = useState<{
    title: string;
    items: Array<{ url: string; caption: string; index: number }>;
  } | null>(null);

  /**
   * Pilih foto: selalu DITAMBAH ke daftar, bukan menggantikan. Di ponsel kamera
   * mengembalikan satu foto per pengambilan, jadi tanpa penambahan foto kedua
   * akan menghapus foto pertama — persis keluhan "foto terganti versi terbaru".
   *
   * Ukuran tidak lagi menyaring apa pun: foto 10 MB ke atas tetap diterima, hanya
   * diberi peringatan per foto di daftar. Yang dilewati cuma berkas bukan
   * JPG/JPEG/PNG atau di atas pagar pengaman server.
   */
  const handlePhotoSelect = (
    list: FileList | null,
    input: HTMLInputElement,
  ) => {
    const incoming = Array.from(list ?? []);
    const accepted = incoming.filter(
      (f) => isPhotoFile(f) && !isPhotoTooLarge(f.size),
    );
    const tooLarge = incoming.filter(
      (f) => isPhotoFile(f) && isPhotoTooLarge(f.size),
    );
    if (tooLarge.length > 0) {
      setError(
        `${tooLarge.length} file dilewati karena melebihi batas pengaman ${formatPhotoSize(PHOTO_MAX_BYTES)}: ${tooLarge.map((f) => f.name).join(", ")}.`,
      );
    } else if (accepted.length < incoming.length) {
      setError("Ada file yang dilewati: hanya JPG/JPEG/PNG.");
    }
    setFiles((prev) => [...prev, ...accepted]);
    setFilePreviews((prev) => [
      ...prev,
      ...accepted.map((f) => URL.createObjectURL(f)),
    ]);
    setFileCaptions((prev) => [...prev, ...accepted.map(() => "")]);
    input.value = "";
  };

  const removePhoto = (index: number) => {
    URL.revokeObjectURL(filePreviews[index]);
    setFiles((prev) => prev.filter((_, i) => i !== index));
    setFilePreviews((prev) => prev.filter((_, i) => i !== index));
    setFileCaptions((prev) => prev.filter((_, i) => i !== index));
  };

  /**
   * Unggah foto yang captionnya sudah terisi — semua sekaligus, atau satu foto
   * lewat `onlyIndex`. Foto tanpa caption TIDAK ikut dikirim dan tetap di
   * daftar, jadi operator bisa memotret dulu beberapa kali lalu mengunggah
   * bertahap tanpa kehilangan foto yang belum diberi caption.
   */
  const handleUpload = async (onlyIndex?: number) => {
    const ready = pickUploadCandidates(files, fileCaptions, onlyIndex);
    const tooLong = ready.find(
      (item) => item.caption.length > MAX_PHOTO_CAPTION_LENGTH,
    );
    if (tooLong) {
      setError(
        `Caption foto ke-${tooLong.index + 1} maksimal ${MAX_PHOTO_CAPTION_LENGTH} karakter.`,
      );
      return;
    }
    if (ready.length === 0) {
      setError(
        onlyIndex === undefined
          ? "Isi caption minimal satu foto. Foto yang captionnya masih kosong tetap menunggu di daftar."
          : `Caption foto ke-${onlyIndex + 1} wajib diisi sebelum diunggah.`,
      );
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      for (const item of ready) form.append("photos", item.file);
      form.append(
        "captions",
        JSON.stringify(ready.map((item) => item.caption)),
      );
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
      // Hanya yang terkirim yang dilepas dari daftar; sisanya tetap menunggu.
      const uploaded = new Set(ready.map((item) => item.index));
      filePreviews.forEach((src, i) => {
        if (uploaded.has(i)) URL.revokeObjectURL(src);
      });
      const restFiles = files.filter((_, i) => !uploaded.has(i));
      setFiles(restFiles);
      setFilePreviews((prev) => prev.filter((_, i) => !uploaded.has(i)));
      setFileCaptions((prev) => prev.filter((_, i) => !uploaded.has(i)));
      notify(
        restFiles.length > 0
          ? `${ready.length} foto terunggah. ${restFiles.length} foto menunggu caption dan tetap di daftar.`
          : `Berhasil mengunggah ${ready.length} foto.`,
      );
      refresh();
    } catch (err) {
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
        `Caption wajib diisi (maks ${MAX_PHOTO_CAPTION_LENGTH} karakter).`,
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
            `Gagal menyimpan caption (kode ${res.status}). Periksa koneksi lalu coba lagi.`,
        );
      }
      notify("Caption foto berhasil disimpan.");
      setCaptionEdits((prev) => {
        const next = { ...prev };
        delete next[photoUrl];
        return next;
      });
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan caption");
    } finally {
      setSavingCaption(null);
    }
  };

  const handleDeletePhoto = async (photoUrl: string) => {
    setConfirmPhoto(null);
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
      notify("Foto berhasil dihapus.");
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus foto");
    } finally {
      setBusy(false);
    }
  };
  return {
    files,
    setFiles,
    filePreviews,
    setFilePreviews,
    fileCaptions,
    setFileCaptions,
    captionEdits,
    setCaptionEdits,
    savingCaption,
    setSavingCaption,
    confirmPhoto,
    setConfirmPhoto,
    photoViewer,
    setPhotoViewer,
    handlePhotoSelect,
    removePhoto,
    handleUpload,
    photoReadyCount,
    handleSaveCaption,
    handleDeletePhoto,
  };
}
