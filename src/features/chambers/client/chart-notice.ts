/**
 * Pesan state grafik saat jendela tidak bisa digambar: tidak ada baris, atau
 * ada baris tetapi sensor terpilih tanpa nilai. Mengembalikan kunci kamus +
 * parameter; teksnya disusun pemanggil lewat `t`. Murni agar aturannya dapat
 * diuji.
 */

import { formatDateTime } from "../../../client/i18n/format.ts";
import type { Locale, MessageKey } from "../../../client/i18n/translate.ts";

export interface ChartNotice {
  key: MessageKey;
  params: Record<string, string | number>;
  /** Aksi yang ditawarkan: sematkan jendela data terakhir, atau kembali live. */
  action: "pin-last" | "unpin" | null;
}

interface ChartNoticeInput {
  /** Ada baris data pada jendela grafik (walau nilai sensor ini null). */
  hasRows: boolean;
  /** Ada minimal satu nilai nyata sensor terpilih pada jendela. */
  hasValues: boolean;
  /** Jendela sedang tersemat (mode riwayat). */
  pinned: boolean;
  /** Waktu ukur terakhir (ISO) dari /latest; null bila belum pernah ada. */
  lastMeasuredAt: string | null;
  /** Label rentang aktif, mis. "15 menit". */
  rangeLabel: string;
  /** Nama sensor terpilih, mis. "MQ-4". */
  sensor: string;
  locale: Locale;
}

/**
 * `null` berarti grafik digambar. Selain itu pesan ini yang ditampilkan —
 * termasuk saat alat mengirim baris tetapi sensor terpilih tanpa nilai, yang
 * dulu tampil sebagai kanvas kosong tanpa penjelasan.
 */
export function chartNotice({
  hasRows,
  hasValues,
  pinned,
  lastMeasuredAt,
  rangeLabel,
  sensor,
  locale,
}: ChartNoticeInput): ChartNotice | null {
  if (hasValues) return null;

  if (hasRows) {
    if (pinned) return { key: "notice.noValuesPinned", params: { sensor }, action: "unpin" };
    return {
      key: "notice.noValues",
      params: { range: rangeLabel, sensor },
      action: lastMeasuredAt ? "pin-last" : null,
    };
  }

  if (pinned) return { key: "notice.emptyPinned", params: {}, action: "unpin" };
  const lastMs = lastMeasuredAt ? Date.parse(lastMeasuredAt) : Number.NaN;
  if (Number.isFinite(lastMs)) {
    return {
      key: "notice.emptyLast",
      params: { range: rangeLabel, time: formatDateTime(locale, lastMs) },
      action: "pin-last",
    };
  }
  return { key: "notice.empty", params: { range: rangeLabel }, action: null };
}
