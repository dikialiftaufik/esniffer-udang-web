/**
 * Aturan antrean foto batch, dipakai tombol unggah di detail batch.
 *
 * Foto dari kamera ponsel datang satu per satu, dan caption sering diisi
 * belakangan. Karena itu antrean tidak boleh menuntut semua caption lengkap
 * sekaligus: yang sudah bercaption diunggah, yang belum tetap menunggu di
 * daftar. Modul ini yang menentukan foto mana ikut terkirim.
 */

import { PHOTO_MAX_FILES_PER_REQUEST } from "../../../shared/dataset/dataset.ts";

/** Memecah antrean agar satu permintaan tidak melewati batas server. */
export function chunkPhotos<T>(items: readonly T[]): T[][] {
  const chunks: T[][] = [];
  for (let start = 0; start < items.length; start += PHOTO_MAX_FILES_PER_REQUEST)
    chunks.push(items.slice(start, start + PHOTO_MAX_FILES_PER_REQUEST));
  return chunks;
}

export interface UploadCandidate {
  /** Posisi foto di antrean — dipakai memisahkan yang sudah terunggah. */
  index: number;
  file: File;
  /** Caption yang sudah dirapikan (trim), dijamin tidak kosong. */
  caption: string;
}

/**
 * Foto yang siap diunggah: captionnya terisi. Tanpa `onlyIndex` semua foto
 * bercaption ikut; dengan `onlyIndex` hanya foto itu (dipakai tombol unggah
 * per foto). Urutan antrean dipertahankan.
 */
export function pickUploadCandidates(
  files: readonly File[],
  captions: readonly string[],
  onlyIndex?: number,
): UploadCandidate[] {
  const picked: UploadCandidate[] = [];
  for (let index = 0; index < files.length; index += 1) {
    if (onlyIndex !== undefined && index !== onlyIndex) continue;
    const caption = (captions[index] ?? "").trim();
    if (caption === "") continue;
    picked.push({ index, file: files[index], caption });
  }
  return picked;
}
