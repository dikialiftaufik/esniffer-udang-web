/**
 * Penyajian nilai sensor monitoring: nilai kini boleh null (sensor error),
 * tetapi angka valid terakhir tetap ditampilkan bersama label waktunya.
 *
 * Modul murni (tanpa React) agar aturan "angka mana yang tampil" dapat diuji
 * dan tidak tersebar di halaman.
 */

import { formatWibTime } from "../../../shared/time/datetime.ts";

/**
 * Umur maksimum nilai valid terakhir yang masih layak tampil. Lebih tua dari
 * ini angkanya sudah tidak mewakili kondisi alat, jadi lebih jujur `--`.
 */
export const MAX_LAST_VALID_AGE_MS = 24 * 60 * 60 * 1000;

export const SENSOR_KEYS = [
  "temperatureC",
  "humidityPercent",
  "mq137Raw",
  "mq136Raw",
  "mq4Raw",
] as const;
export type SensorKey = (typeof SENSOR_KEYS)[number];

export interface LastValidValue {
  value: number;
  measuredAt: string;
}

export interface SensorCell {
  value: number | null;
  quality?: string | null;
  /** Diisi server (/latest) untuk kolom yang nilainya null pada reading terakhir. */
  lastValid?: LastValidValue | null;
}

export interface SensorDisplay {
  /** Angka yang ditampilkan; null berarti benar-benar tidak ada angka. */
  value: number | null;
  /** true bila angka berasal dari pembacaan valid terakhir, bukan pembacaan kini. */
  isLastValid: boolean;
  /** Waktu pembacaan angka tersebut (ISO), null bila tidak ada angka. */
  at: string | null;
}

const EMPTY_DISPLAY: SensorDisplay = { value: null, isLastValid: false, at: null };

function usableLastValid(
  lastValid: LastValidValue | null | undefined,
  nowMs: number,
): SensorDisplay | null {
  if (!lastValid) return null;
  const { value, measuredAt } = lastValid;
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const measuredMs = Date.parse(measuredAt);
  if (!Number.isFinite(measuredMs)) return null;
  if (nowMs - measuredMs > MAX_LAST_VALID_AGE_MS) return null;
  return { value, isLastValid: true, at: measuredAt };
}

/** Satu sel sensor: pakai nilai kini bila ada, selain itu nilai valid terakhir. */
export function resolveSensorDisplay(
  cell: SensorCell | null | undefined,
  currentAt: string | null | undefined,
  nowMs: number,
  fallbackLastValid?: LastValidValue | null,
): SensorDisplay {
  if (cell && cell.value !== null && Number.isFinite(cell.value)) {
    return { value: cell.value, isLastValid: false, at: currentAt ?? null };
  }
  return (
    usableLastValid(cell?.lastValid, nowMs) ??
    usableLastValid(fallbackLastValid, nowMs) ??
    EMPTY_DISPLAY
  );
}

/**
 * Semua sel sensor untuk halaman. `latest` adalah reading dari /latest: sumber
 * `lastValid` tetap dipakai walau `current` (tick SSE) lebih baru dan tidak
 * membawa riwayat, supaya angka tidak berkedip kembali ke `--`.
 */
export function resolveSensorDisplays({
  current,
  latest,
  currentAt,
  nowMs,
}: {
  current: Partial<Record<SensorKey, SensorCell>> | null | undefined;
  latest?: Partial<Record<SensorKey, SensorCell>> | null;
  currentAt?: string | null;
  nowMs: number;
}): Record<SensorKey, SensorDisplay> {
  const result = {} as Record<SensorKey, SensorDisplay>;
  for (const key of SENSOR_KEYS) {
    result[key] = resolveSensorDisplay(
      current?.[key],
      currentAt,
      nowMs,
      latest?.[key]?.lastValid,
    );
  }
  return result;
}

/**
 * Jam WIB angka yang tampil (`14:01:21`), tanpa akhiran; null bila tidak ada
 * angka atau waktunya tidak terbaca. Kalimatnya disusun lewat kamus
 * (mis. `card.lastValid`, `panel.dhtFailedSince`).
 */
export function displayCaption(display: SensorDisplay): string | null {
  if (!display.at) return null;
  const atMs = Date.parse(display.at);
  if (!Number.isFinite(atMs)) return null;
  return formatWibTime(new Date(atMs), { label: false });
}

/** Nilai mentah yang boleh dipercaya sebagai kondisi kini (bukan nilai lama). */
export function isCurrentValue(display: SensorDisplay): boolean {
  return display.value !== null && !display.isLastValid;
}
