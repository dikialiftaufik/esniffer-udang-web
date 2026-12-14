/** Kontrak daftar Kelompok: target tahap dan bentuk respons `GET /api/v1/batches?page=`. */

/** Jumlah tahap untuk dianggap selesai tanpa "Akhiri pengujian". */
export const TARGET_STAGES = { room_temp: 9, cold: 7 } as const;
export const LIST_PAGE_SIZES = [10, 25, 50] as const;
export const DEFAULT_LIST_PAGE_SIZE = 10;
export const MAX_SEARCH_LENGTH = 100;
export const LIST_STATUSES = ["all", "active", "done"] as const;
export const LIST_SORTS = ["location", "procuredAt", "roomProgress", "coldProgress", "status"] as const;

export type ListStatus = (typeof LIST_STATUSES)[number];
export type ListSort = (typeof LIST_SORTS)[number];

export interface StageProgress {
  /** Tahap COMPLETE/LOCKED. */
  done: number;
  /** Pembagi persen: target, jumlah tahap, atau tahap selesai bila diakhiri. */
  total: number;
  percent: number;
  /** Nomor tahap yang sedang berjalan; null = tidak ada. */
  openStage: number | null;
  complete: boolean;
}

export interface BatchListItem {
  batchId: string;
  marketSource: string;
  procuredAtUtc: string;
  status: "active" | "done";
  room: StageProgress;
  cold: StageProgress;
}

export interface BatchListMeta {
  page: number;
  pageSize: number;
  total: number;
  counts: Record<ListStatus, number>;
}
