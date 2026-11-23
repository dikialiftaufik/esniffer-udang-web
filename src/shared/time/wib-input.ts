import { DatasetValidationError, wibInputToUtc } from "../dataset/dataset.ts";

/**
 * Konversi input `datetime-local` berlabel WIB.
 *
 * Aturan ini dipakai lintas fitur (wizard batch, editor sesi, riwayat chamber),
 * jadi tinggal di `shared/time` dan bukan di dalam model satu fitur.
 */

/** Parse input `datetime-local` sebagai waktu WIB → Date UTC. */
export function parseWibInput(value: string): { date?: Date; error?: string } {
  if (value.trim() === "") return { error: "Wajib diisi." };
  try {
    return { date: wibInputToUtc(value.replace("T", " ")) };
  } catch {
    return { error: "Format tanggal tidak valid." };
  }
}

/**
 * Konversi input `datetime-local` berlabel WIB menjadi ISO UTC untuk disimpan.
 * Memakai interpretasi WIB yang sama dengan validasinya, bukan waktu lokal
 * device — supaya yang tersimpan sama dengan yang dilihat dan diuji.
 */
export function wibInputToUtcIso(value: string): string {
  const parsed = parseWibInput(value);
  if (!parsed.date) {
    throw new DatasetValidationError(
      "INVALID_DATETIME",
      `Format tanggal tidak valid: ${value}`,
    );
  }
  return parsed.date.toISOString();
}
