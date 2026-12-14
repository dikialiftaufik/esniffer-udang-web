/**
 * Model tabel riwayat: kolom, kunci pengurutan, dan kapan jendela
 * dibekukan ulang. Murni tanpa React agar aturannya dapat diuji tanpa DOM.
 */

import type { TimeWindow } from "./ranges.ts";
import { CARD_ORDER, READING_KEY } from "./sensor-cards.ts";

export const PAGE_SIZES = [10, 25, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 25;

export type SortField =
  | "measuredAt"
  | "mq137Raw"
  | "mq136Raw"
  | "mq4Raw"
  | "temperatureC"
  | "humidityPercent";
export type SortOrder = "asc" | "desc";

/**
 * Kolom sensor dari kiri ke kanan setelah kolom Waktu. Diturunkan dari
 * `CARD_ORDER`, jadi urutan tabel selalu sama dengan urutan kartu.
 */
export const SENSOR_COLUMNS = CARD_ORDER.map((sensor) => ({
  sensor,
  sort: READING_KEY[sensor],
  field: READING_KEY[sensor],
}));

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
