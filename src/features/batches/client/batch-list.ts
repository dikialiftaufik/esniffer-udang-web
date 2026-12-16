/** State URL halaman Kelompok dan keterangan progress. Murni tanpa React. */

import {
  DEFAULT_LIST_PAGE_SIZE,
  LIST_PAGE_SIZES,
  LIST_SORTS,
  LIST_STATUSES,
  MAX_SEARCH_LENGTH,
  SOURCE_PREFIX,
  type ListSort,
  type ListStatus,
  type SourceType,
  type StageProgress,
} from "../../../shared/dataset/batch-list.ts";

export interface ListState {
  q: string;
  status: ListStatus;
  /** `YYYY-MM-DD` hari WIB. */
  from: string | null;
  to: string | null;
  sort: ListSort | null;
  order: "asc" | "desc";
  page: number;
  pageSize: number;
}

const isDay = (value: string | null): value is string => {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const ms = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(ms) && new Date(ms).toISOString().startsWith(value);
};

export function readListState(params: { get(name: string): string | null }): ListState {
  const page = params.get("page") ?? "";
  const size = Number(params.get("pageSize"));
  const from = params.get("from");
  const to = params.get("to");
  return {
    q: (params.get("q") ?? "").slice(0, MAX_SEARCH_LENGTH),
    status: LIST_STATUSES.find((s) => s === params.get("status")) ?? "all",
    from: isDay(from) ? from : null,
    to: isDay(to) ? to : null,
    sort: LIST_SORTS.find((s) => s === params.get("sort")) ?? null,
    order: params.get("order") === "asc" ? "asc" : "desc",
    page: /^[1-9]\d{0,6}$/.test(page) ? Number(page) : 1,
    pageSize: LIST_PAGE_SIZES.find((s) => s === size) ?? DEFAULT_LIST_PAGE_SIZE,
  };
}

/** Nilai bawaan tidak ditulis, supaya URL tetap pendek. */
export function writeListState(state: ListState): URLSearchParams {
  const params = new URLSearchParams();
  if (state.q) params.set("q", state.q);
  if (state.status !== "all") params.set("status", state.status);
  if (state.from) params.set("from", state.from);
  if (state.to) params.set("to", state.to);
  if (state.sort) {
    params.set("sort", state.sort);
    params.set("order", state.order);
  }
  if (state.page !== 1) params.set("page", String(state.page));
  if (state.pageSize !== DEFAULT_LIST_PAGE_SIZE) params.set("pageSize", String(state.pageSize));
  return params;
}

/** Query API: sama dengan URL, tetapi `page` dan `pageSize` selalu dikirim. */
export function apiQuery(state: ListState): URLSearchParams {
  const params = writeListState(state);
  params.delete("page");
  params.delete("pageSize");
  return new URLSearchParams([
    ["page", String(state.page)],
    ...params,
    ["pageSize", String(state.pageSize)],
  ]);
}

/**
 * Klik judul kolom: kolom sama dibalik; kolom baru naik, kecuali tanggal.
 * Tanpa `sort`, kolom tanggal sudah tampil "▼", jadi dari situ ia langsung dibalik.
 */
export function nextSort(state: ListState, column: ListSort): Pick<ListState, "sort" | "order" | "page"> {
  const first = column === "procuredAt" && state.sort !== null ? "desc" : "asc";
  const order = state.sort === column ? (state.order === "asc" ? "desc" : "asc") : first;
  return { sort: column, order, page: 1 };
}

export type ProgressCaption =
  | { kind: "running"; stage: number }
  | { kind: "count"; done: number; total: number }
  | { kind: "notStarted" }
  | { kind: "untested" }
  | null;

export function progressCaption(p: StageProgress): ProgressCaption {
  if (p.openStage !== null) return { kind: "running", stage: p.openStage };
  if (p.complete) return p.done === 0 ? { kind: "untested" } : null;
  return p.done === 0 ? { kind: "notStarted" } : { kind: "count", done: p.done, total: p.total };
}

/** Kunci kamus untuk "Pasar {name}"; null bila nama sudah menyebut jenisnya. */
export function placeKey(sourceType: SourceType, name: string) {
  return new RegExp(`^(${SOURCE_PREFIX[sourceType].has})\\b`, "i").test(name)
    ? null
    : (`batchList.place.${sourceType}` as const);
}
