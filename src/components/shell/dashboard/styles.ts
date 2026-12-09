/** Kelas bersama navbar v2 (mockup: .ib, .np/.am/.lm, .mi, .lo, .dv, .nx). Warna hanya lewat token. */

/** Tombol ikon 44×44. */
export const iconButton =
  "relative inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--bd)] bg-[var(--nav)] text-[var(--lab)] hover:bg-[var(--hov)] aria-expanded:border-[var(--navontx)] aria-expanded:bg-[var(--navon)]";

/** Panel menu yang menggantung di bawah pemicunya. */
export const panel =
  "absolute top-[52px] z-40 box-border max-w-[calc(100vw-32px)] rounded-[14px] border border-[var(--menubd)] bg-[var(--menu)] text-[var(--tx)] shadow-[0_12px_28px_var(--shadow)]";

/** Baris aksi di menu, tanpa warna (warna teks diwarisi dari panel). */
export const menuItemBase =
  "flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-[10px] px-2.5 text-left text-[15px] font-medium no-underline disabled:cursor-not-allowed disabled:opacity-60";

/** Baris aksi di menu. */
export const menuItem = `${menuItemBase} hover:bg-[var(--hov)]`;

/** Pilihan bertanda centang (bahasa, ruang deteksi). */
export const optionItem =
  "group flex w-full cursor-pointer items-center gap-3 rounded-[10px] px-2.5 text-left text-[var(--tx)] no-underline hover:bg-[var(--hov)] aria-checked:bg-[var(--navon)] aria-checked:text-[var(--navontx)] aria-selected:bg-[var(--navon)] aria-selected:text-[var(--navontx)]";

/** Centang yang hanya tampak pada pilihan aktif. */
export const optionCheck =
  "invisible inline-flex group-aria-checked:visible group-aria-selected:visible";

export const divider = "mx-1 my-1.5 h-px bg-[var(--bd)]";

/** Tombol tutup 44×44 di kepala panel. */
export const closeButton =
  "-mr-1 inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[10px] text-[var(--mu)] hover:bg-[var(--hov)] hover:text-[var(--tx)]";

/** Lingkaran inisial akun. */
export const avatar =
  "inline-flex shrink-0 items-center justify-center rounded-full bg-[var(--av)] font-bold text-[var(--avtx)]";
