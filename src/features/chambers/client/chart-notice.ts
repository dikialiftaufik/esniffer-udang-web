/**
 * Pesan state grafik saat jendela tidak bisa digambar: memuat, gagal ambil,
 * atau tidak ada nilai. Dipisah dari ChartPanel agar aturannya dapat diuji dan
 * panelnya tetap tipis.
 */

import { formatWibDateTime } from "../../../shared/time/datetime.ts";

export interface ChartNotice {
  message: string;
  /** Aksi yang ditawarkan: sematkan jendela data terakhir, atau kembali live. */
  action: "pin-last" | "unpin" | null;
}

interface ChartNoticeInput {
  /** Ada baris data pada jendela grafik (walau semuanya null). */
  hasRows: boolean;
  /** Ada minimal satu nilai sensor nyata pada jendela. */
  hasValues: boolean;
  /** Jendela sedang tersemat (mode riwayat). */
  pinned: boolean;
  /** Waktu ukur terakhir (ISO) dari /latest; null bila belum pernah ada. */
  lastMeasuredAt: string | null;
  /** Label rentang aktif, mis. "1m". */
  rangeLabel: string;
}

/**
 * `null` berarti grafik digambar. Selain itu, pesan ini yang ditampilkan —
 * termasuk saat alat mengirim baris tetapi semua sensornya error, yang dulu
 * tampil sebagai kanvas kosong tanpa penjelasan.
 */
export function chartNotice({
  hasRows,
  hasValues,
  pinned,
  lastMeasuredAt,
  rangeLabel,
}: ChartNoticeInput): ChartNotice | null {
  if (hasValues) return null;

  const allError =
    "semua sensor melaporkan error (tanpa nilai) pada rentang ini";
  if (hasRows) {
    if (pinned) {
      return {
        message: `Alat mengirim data di jendela data terakhir ini, tetapi ${allError}.`,
        action: "unpin",
      };
    }
    return {
      message: `Alat mengirim data pada rentang ${rangeLabel}, tetapi ${allError}.`,
      action: lastMeasuredAt ? "pin-last" : null,
    };
  }

  if (pinned) {
    return {
      message: "Tidak ada data sensor di jendela data terakhir ini.",
      action: "unpin",
    };
  }
  if (lastMeasuredAt) {
    return {
      message: `Tidak ada data sensor pada rentang ${rangeLabel}. Data terakhir tercatat ${formatWibDateTime(new Date(lastMeasuredAt), true)}.`,
      action: "pin-last",
    };
  }
  return {
    message: `Tidak ada data sensor pada rentang ${rangeLabel}.`,
    action: null,
  };
}
