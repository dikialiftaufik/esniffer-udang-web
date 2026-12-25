/**
 * Kelas formulir bersama dashboard v2 (token var(--…), grid 8 pt).
 * Dipakai halaman Edit Profil dan manajemen Ruang Deteksi supaya jarak,
 * radius, border, dan keadaan readonly/invalid selalu seragam.
 */

/** Kartu utama pada kolom kiri. */
export const FORM_CARD =
  "flex flex-col gap-4 rounded-2xl border border-[var(--bd)] bg-[var(--nav)] p-4 md:p-6";

/** Kartu ringkasan / pratinjau pada kolom samping kanan. */
export const SUMMARY_CARD =
  "flex flex-col gap-4 rounded-2xl border border-[var(--bd)] bg-[var(--nav)] p-4 md:p-6";

/** Kartu zona bahaya (hapus ruang deteksi). */
export const DANGER_CARD =
  "flex flex-col gap-4 rounded-2xl border border-[var(--danger)] bg-[var(--nav)] p-4 md:p-6";

/** Judul kartu bagian. */
export const SECTION_TITLE =
  "m-0 text-base font-bold leading-6 text-[var(--tx)] md:text-lg md:leading-7";

/** Subjudul kartu bagian. */
export const SECTION_SUBTITLE = "m-0 text-sm leading-5 text-[var(--mu)]";

/** Label kolom isian. */
export const FIELD_LABEL =
  "inline-flex items-center gap-2 text-sm font-semibold leading-5 text-[var(--tx)]";

/** Lencana "Opsional" di samping label atau judul bagian. */
export const OPTIONAL_BADGE =
  "inline-flex items-center rounded-lg bg-[var(--st)] px-2 py-0.5 text-xs font-medium leading-4 text-[var(--mu)]";

/** Keterangan bantuan di bawah kolom. */
export const FIELD_HINT = "m-0 text-xs leading-4 text-[var(--mu)]";

/** Pesan galat di bawah kolom. */
export const FIELD_ERROR = "m-0 text-xs font-medium leading-4 text-[var(--danger)]";

/**
 * Kolom input teks/email/password v2.
 * Memakai `[&[readonly]]` (bukan `:read-only:`) agar latar abu-abu hanya
 * tampil pada kolom yang memang terkunci/readonly.
 */
export const FIELD_INPUT =
  "box-border h-10 w-full min-w-0 rounded-lg border border-[var(--ctl)] bg-[var(--inp)] px-3 text-sm leading-5 text-[var(--tx)] placeholder:text-[var(--mu)] [&[readonly]]:cursor-default [&[readonly]]:border-[var(--bd)] [&[readonly]]:bg-[var(--st)] [&[readonly]]:text-[var(--mu)] disabled:cursor-not-allowed disabled:border-[var(--bd)] disabled:bg-[var(--st)] disabled:text-[var(--mu)] aria-invalid:border-[var(--danger)]";

/** Kotak sorotan untuk checkbox publikasi / status informasi. */
export const INSET_BOX =
  "rounded-xl border border-[var(--bd)] bg-[var(--st)] p-3 md:p-4";

/** Kotak pesan memuat / kosong / galat. */
export const STATE_BOX =
  "flex min-h-40 flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-[var(--bd)] bg-[var(--nav)] p-6 text-center text-sm leading-5 text-[var(--mu)]";
