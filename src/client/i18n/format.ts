/** Format angka dan waktu per bahasa. Waktu selalu WIB, tanpa akhiran "WIB". */
import {
  formatWibTime,
  WIB_TIME_ZONE,
} from "../../shared/time/datetime.ts";
import type { Locale } from "./translate.ts";

const INTL_LOCALE: Record<Locale, string> = { id: "id-ID", en: "en-US" };

export function formatNumber(
  locale: Locale,
  value: number | null,
  decimals: number,
): string {
  // Tanpa data, atau hasil hitung tak terdefinisi (mis. bagi nol) → "—".
  if (value === null || !Number.isFinite(value)) return "—";
  return value.toLocaleString(INTL_LOCALE[locale], {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/** Bagian tanggal WIB; urutannya disusun sendiri agar "hari bulan tahun". */
function dateParts(locale: Locale, ms: number) {
  const parts = new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    timeZone: WIB_TIME_ZONE,
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).formatToParts(ms);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";
  return {
    weekday: part("weekday"),
    date: `${part("day")} ${part("month")} ${part("year")}`,
  };
}

/** `HH:mm:ss`. */
export function formatClock(ms: number): string {
  return formatWibTime(new Date(ms), { label: false });
}

/** `17 Agu 2026 00:00:00`. */
export function formatDateTime(locale: Locale, ms: number): string {
  return `${dateParts(locale, ms).date} ${formatClock(ms)}`;
}

/** `17 Agu 2026`. */
export function formatDate(locale: Locale, ms: number): string {
  return dateParts(locale, ms).date;
}

/** `Senin, 17 Agu 2026`. */
export function formatDay(locale: Locale, ms: number): string {
  const { weekday, date } = dateParts(locale, ms);
  return `${weekday}, ${date}`;
}

function wibParts(locale: Locale, ms: number, options: Intl.DateTimeFormatOptions) {
  const parts = new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    timeZone: WIB_TIME_ZONE,
    ...options,
  }).formatToParts(ms);
  return (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";
}

/** `Senin, 17 Agustus 2026` (tooltip grafik: nama bulan lengkap). */
export function formatLongDay(locale: Locale, ms: number): string {
  const part = wibParts(locale, ms, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return `${part("weekday")}, ${part("day")} ${part("month")} ${part("year")}`;
}

/** `8 Des` (baris tanggal sumbu X). */
export function formatShortDate(locale: Locale, ms: number): string {
  const part = wibParts(locale, ms, { day: "numeric", month: "short" });
  return `${part("day")} ${part("month")}`;
}

/** `6 November 2026` (nama bulan penuh), zona WIB. */
export function formatLongDate(locale: Locale, ms: number): string {
  const parts = new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    timeZone: WIB_TIME_ZONE,
    day: "numeric",
    month: "long",
    year: "numeric",
  }).formatToParts(ms);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("day")} ${part("month")} ${part("year")}`;
}
