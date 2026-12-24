/**
 * Kelas kontrol bersama dashboard chamber: satu ukuran untuk semua tombol,
 * pilihan, chip, dan segmen (tinggi 40 px, sudut 8 px, teks 14 px, ikon 16 px,
 * jarak ikon–teks 8 px). Komponen memakai kelas ini, tidak menulis ukuran
 * sendiri, supaya Refresh, Unduh CSV, Live/Riwayat, dan lainnya selalu sama.
 */

/** Ukuran ikon di dalam kontrol. */
export const CONTROL_ICON = 16;

const BASE =
  "box-border inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg border px-3 text-sm font-semibold leading-5 no-underline disabled:cursor-not-allowed disabled:opacity-50";

/** Tombol sekunder (garis). */
export const BUTTON = `${BASE} border-[var(--ctl)] bg-[var(--nav)] text-[var(--tx)] hover:bg-[var(--hov)] disabled:hover:bg-[var(--nav)]`;

/** Tombol utama (aksi terpenting di kelompoknya). */
export const BUTTON_PRIMARY = `${BASE} border-[var(--navontx)] bg-[var(--navon)] text-[var(--navontx)] hover:bg-[var(--hov)] disabled:hover:bg-[var(--navon)]`;

/**
 * Tombol aksi isi penuh (mis. Unduh CSV). Sengaja berbeda dari BUTTON_PRIMARY
 * dan BUTTON_CURRENT yang memakai warna "terpilih" (--navon), supaya aksi tidak
 * terbaca sebagai segmen aktif Grafik/Tabel di dekatnya.
 */
export const BUTTON_ACTION = `${BASE} border-[var(--navontx)] bg-[var(--navontx)] text-[var(--nav)] hover:opacity-90 disabled:hover:opacity-50`;

/** Tombol di atas latar berwarna (banner): mewarisi warna teks banner. */
export const BUTTON_ON_TONE = `${BASE} border-current bg-transparent text-inherit hover:bg-[var(--hov)] disabled:hover:bg-transparent`;

/** Tombol berisi ikon saja (persegi 40 × 40). */
export const BUTTON_ICON = `${BUTTON} w-10 px-0`;

/** Aksi menghapus: garis, latar, dan teks warna bahaya, selalu dengan ikon `trash`. */
export const BUTTON_DANGER = `${BASE} border-[var(--danger)] bg-[var(--dangerbg)] text-[var(--danger)] hover:opacity-80`;

/** Tautan kembali di atas judul halaman: teks berwarna dengan ikon panah, tanpa kotak. */
export const LINK_BACK =
  "inline-flex h-10 items-center gap-2 self-start text-sm font-semibold leading-5 text-[var(--navontx)] no-underline hover:underline";

/** Halaman aktif / pilihan aktif dalam deretan tombol. */
export const BUTTON_CURRENT = `${BASE} cursor-default border-[var(--navontx)] bg-[var(--navon)] text-[var(--navontx)]`;

/** `<select>` bawaan dengan ukuran kontrol. */
export const SELECT =
  "box-border h-10 cursor-pointer rounded-lg border border-[var(--ctl)] bg-[var(--inp)] px-3 text-sm font-medium leading-5 text-[var(--tx)]";

/** Chip informasi (bukan tombol), mis. jam server dan status koneksi. */
export const CHIP = "box-border inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border px-3 text-sm leading-5";

/** Wadah tombol segmen (Live/Riwayat, Grafik/Tabel). */
export const SEGMENT_GROUP =
  "box-border inline-flex h-10 shrink-0 overflow-hidden rounded-lg border border-[var(--bd)] bg-[var(--nav)]";

/** Satu tombol segmen; `aria-pressed` menandai pilihan aktif. */
export const SEGMENT_BUTTON =
  "inline-flex h-full cursor-pointer items-center gap-2 whitespace-nowrap px-3 text-sm font-semibold leading-5 text-[var(--tx)] hover:bg-[var(--hov)] aria-pressed:bg-[var(--navon)] aria-pressed:text-[var(--navontx)]";

/**
 * Lencana jumlah di dalam tombol atau pilihan: angka terpisah dari teksnya.
 * Terisi penuh bila induknya (`group`) sedang dipilih.
 */
export const COUNT_BADGE =
  "v2-mono inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full border border-[var(--bd)] bg-[var(--st)] px-2 text-sm font-bold leading-5 text-[var(--tx)] group-aria-pressed:border-[var(--navontx)] group-aria-pressed:bg-[var(--navontx)] group-aria-pressed:text-[var(--nav)] group-aria-selected:border-[var(--navontx)] group-aria-selected:bg-[var(--navontx)] group-aria-selected:text-[var(--nav)]";

/** Label kecil di samping kontrol. */
export const CONTROL_LABEL = "text-sm font-semibold leading-5 text-[var(--mu)]";
