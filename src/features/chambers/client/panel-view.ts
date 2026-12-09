/**
 * Teks kepala panel grafik: baris jendela waktu, catatan mode data, dan chip
 * koneksi perangkat. Murni tanpa React; kalimat lewat kunci kamus.
 */

import { formatClock, formatDateTime } from "../../../client/i18n/format.ts";
import type { Locale, MessageKey } from "../../../client/i18n/translate.ts";
import { toWibParts } from "../../../shared/time/datetime.ts";
import type { TimeWindow } from "./ranges.ts";

export interface TextRef {
  key: MessageKey;
  params: Record<string, string | number>;
}

function sameWibDay(aMs: number, bMs: number): boolean {
  return toWibParts(new Date(aMs)).date === toWibParts(new Date(bMs)).date;
}

/**
 * Parameter `panel.window` ("{from} – {to} WIB"). Awal dan akhir di hari WIB
 * yang sama → tanggal ditulis sekali.
 */
export function windowParams(locale: Locale, fromMs: number, toMs: number) {
  return {
    from: formatDateTime(locale, fromMs),
    to: sameWibDay(fromMs, toMs) ? formatClock(toMs) : formatDateTime(locale, toMs),
  };
}

/** Baris kedua kepala panel: live (dengan jarak titik), riwayat, atau offline. */
export function modeNote(anchor: TimeWindow["anchor"], interval: string | null): TextRef {
  if (anchor === "pinned") return { key: "panel.historyNote", params: {} };
  if (anchor === "last-data") return { key: "panel.offlineNote", params: {} };
  return interval
    ? { key: "panel.liveCadence", params: { interval } }
    : { key: "panel.modeLive", params: {} };
}

export type ChipTone = "on" | "off" | "neutral";

export interface ConnectionInfo {
  state: "ONLINE" | "OFFLINE" | "UNKNOWN";
  lastSeenAt: string | null;
}

/**
 * Chip status koneksi dari `connection.state`. Selalu teks + titik, jadi status
 * tidak hanya dibedakan warna. Tanpa perangkat → netral "Belum ada perangkat".
 *
 * Saat jendela live berhenti di data terakhir (`anchor` "last-data", data lebih
 * tua dari 15 dtk) panel menampilkan banner offline. Server bisa masih menandai
 * perangkat ONLINE; chip lalu netral "Online · tanpa data baru" supaya tidak
 * tampil hijau di samping banner merah.
 */
export function connectionChip(
  connection: ConnectionInfo | null,
  locale: Locale,
  anchor: TimeWindow["anchor"] = "now",
): TextRef & { tone: ChipTone } {
  if (!connection) return { tone: "neutral", key: "page.noDevice", params: {} };
  if (connection.state === "ONLINE") {
    return anchor === "last-data"
      ? { tone: "neutral", key: "panel.onlineNoData", params: {} }
      : { tone: "on", key: "panel.online", params: {} };
  }
  if (connection.state === "OFFLINE") {
    const seenMs = connection.lastSeenAt ? Date.parse(connection.lastSeenAt) : Number.NaN;
    const time = Number.isFinite(seenMs) ? formatDateTime(locale, seenMs) : "—";
    return { tone: "off", key: "panel.offlineSince", params: { time } };
  }
  return { tone: "neutral", key: "panel.unknown", params: {} };
}
