/**
 * Model tabel riwayat: kolom, kunci pengurutan, paginasi, dan kapan jendela
 * dibekukan ulang. Murni tanpa React agar aturannya dapat diuji tanpa DOM.
 */

import type { TimeWindow } from "./ranges.ts";
import type { SeriesKey } from "./series.ts";

export const PAGE_SIZES = [10, 25, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 25;

/**
 * Batas baris unduhan CSV bawaan server (`DEFAULT_MAX_EXPORT_ROWS`). Server
 * boleh mengaturnya lain; 413 tetap ditangani, ini hanya peringatan dini.
 */
export const CSV_MAX_ROWS = 200_000;

export type SortField =
  | "measuredAt"
  | "mq137Raw"
  | "mq136Raw"
  | "mq4Raw"
  | "temperatureC"
  | "humidityPercent";
export type SortOrder = "asc" | "desc";

/** Kolom sensor dari kiri ke kanan setelah kolom Waktu (urutan kartu). */
export const SENSOR_COLUMNS = [
  { sensor: "mq136", sort: "mq136Raw", field: "mq136Raw" },
  { sensor: "mq4", sort: "mq4Raw", field: "mq4Raw" },
  { sensor: "mq137", sort: "mq137Raw", field: "mq137Raw" },
  { sensor: "hum", sort: "humidityPercent", field: "humidityPercent" },
  { sensor: "temp", sort: "temperatureC", field: "temperatureC" },
] as const satisfies readonly {
  sensor: SeriesKey;
  sort: SortField;
  field: "mq136Raw" | "mq4Raw" | "mq137Raw" | "humidityPercent" | "temperatureC";
}[];

/**
 * Kunci pembekuan: berubah → tabel membekukan jendela dan snapshot baru.
 * Jendela live bergeser tiap detik, jadi hanya panjang rentangnya yang dihitung;
 * jendela riwayat dikenali dari batasnya, jendela "data terakhir" dari akhirnya.
 */
export function freezeKey(window: TimeWindow): string {
  if (window.anchor === "pinned") return `pinned|${window.fromMs}|${window.toMs}`;
  const span = window.toMs - window.fromMs;
  return window.anchor === "last-data"
    ? `last-data|${span}|${window.toMs}`
    : `now|${span}`;
}

/** Nomor halaman dengan elipsis: awal, akhir, dan tetangga halaman aktif. */
export function pageItems(page: number, pageCount: number): Array<number | "gap"> {
  const wanted = new Set(
    [1, pageCount, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pageCount),
  );
  const sorted = [...wanted].sort((a, b) => a - b);
  const items: Array<number | "gap"> = [];
  sorted.forEach((n, i) => {
    const previous = sorted[i - 1];
    if (previous !== undefined && n - previous > 1) {
      // Selisih satu angka: tampilkan angkanya, bukan elipsis.
      items.push(n - previous === 2 ? n - 1 : "gap");
    }
    items.push(n);
  });
  return items;
}

export function pageCountOf(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

/** Baris yang tampil (`a–b dari n`); `shown` = jumlah baris halaman ini. */
export function rowRange(page: number, pageSize: number, total: number, shown: number) {
  if (total === 0 || shown === 0) return { from: 0, to: 0 };
  const from = (page - 1) * pageSize + 1;
  return { from, to: from + shown - 1 };
}

export function pageQuery(a: {
  from: string;
  to: string;
  page: number;
  pageSize: number;
  sort: SortField;
  order: SortOrder;
  snapshot: string | null;
  deviceId: string | null;
}): URLSearchParams {
  const query = new URLSearchParams({
    from: a.from,
    to: a.to,
    page: String(a.page),
    limit: String(a.pageSize),
    sort: a.sort,
    order: a.order,
  });
  if (a.snapshot !== null) query.set("snapshotWatermark", a.snapshot);
  if (a.deviceId) query.set("deviceId", a.deviceId);
  return query;
}
