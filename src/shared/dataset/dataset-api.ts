/** Public dataset wire codes, shared by server and browser. */

/**
 * Serialisasi + parsing khusus API dataset (PRD §5.2).
 * Kontrak API memakai kode English lowercase persis CSV (market/farm,
 * room_temp/cold); konversi ke enum UPPER_CASE Prisma terpusat di sini
 * agar route tetap tipis.
 */

export type ApiSourceType = "market" | "farm" | "supermarket";

export type ApiInitialCondition = "dead" | "alive";

export type ApiVisualCheck =
  "normal" | "melanosis" | "damaged" | "mixed_species";

/**
 * Mode penyimpanan grup dingin (revisi putaran 2 butir 1). Kontrak API
 * memakai lowercase chamber/plain_fridge, mengikuti pola storageCondition.
 */
export type ApiColdStorageMode = "chamber" | "plain_fridge";

/** Status sesi di kontrak API: selalu lowercase (DB menyimpan UPPER_CASE). UI wajib bandingkan lowercase. */
export type ApiSessionStatus = "open" | "complete" | "incomplete" | "locked";
