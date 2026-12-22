/**
 * Model pemilih rentang tanggal + jam mode riwayat: hari kalender WIB, preset
 * ("Hari ini", "Bulan lalu", …), grid bulan, dan validasi rentang. Murni tanpa
 * React. WIB = UTC+7 tanpa musim panas, jadi cukup geser 7 jam.
 */

import type { MessageKey } from "./i18n/translate.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WIB_OFFSET_MS = 7 * HOUR;

/** Batas panjang rentang (sama dengan pilihan rentang terpanjang, 1 tahun). */
export const MAX_SPAN_MS = 366 * DAY;

/** Satu hari kalender WIB; `month` 0–11. */
export interface CalendarDay {
  year: number;
  month: number;
  day: number;
}

export interface WibParts extends CalendarDay {
  hour: number;
  minute: number;
}

export function wibParts(ms: number): WibParts {
  const d = new Date(ms + WIB_OFFSET_MS);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth(),
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
  };
}

/** Epoch ms dari tanggal + jam WIB (bulan/hari di luar batas digulung oleh `Date.UTC`). */
export function wibMs(year: number, month: number, day: number, hour = 0, minute = 0): number {
  return Date.UTC(year, month, day, hour, minute) - WIB_OFFSET_MS;
}

/** Awal hari WIB (00:00) dari epoch ms. */
export function startOfWibDay(ms: number): number {
  const p = wibParts(ms);
  return wibMs(p.year, p.month, p.day);
}

export function dayKey(day: CalendarDay): number {
  return day.year * 10_000 + day.month * 100 + day.day;
}

export function sameDay(a: CalendarDay | null, b: CalendarDay | null): boolean {
  return a !== null && b !== null && dayKey(a) === dayKey(b);
}

export type PresetKey =
  | "today"
  | "yesterday"
  | "thisWeek"
  | "last7Days"
  | "last28Days"
  | "thisMonth"
  | "lastMonth"
  | "thisYear";

export const PRESETS: readonly { key: PresetKey; labelKey: MessageKey }[] = [
  { key: "today", labelKey: "picker.today" },
  { key: "yesterday", labelKey: "picker.yesterday" },
  { key: "thisWeek", labelKey: "picker.thisWeek" },
  { key: "last7Days", labelKey: "picker.last7Days" },
  { key: "last28Days", labelKey: "picker.last28Days" },
  { key: "thisMonth", labelKey: "picker.thisMonth" },
  { key: "lastMonth", labelKey: "picker.lastMonth" },
  { key: "thisYear", labelKey: "picker.thisYear" },
];

/**
 * Rentang preset, dibulatkan ke menit (jam dipilih per menit). Akhir yang
 * masih berjalan berhenti di "sekarang"; hari/bulan yang sudah lewat berakhir
 * pukul 23:59. `weekStartsOn`: 1 = Senin (id), 0 = Minggu (en).
 */
export function presetRange(
  key: PresetKey,
  nowMs: number,
  weekStartsOn: 0 | 1,
  /** Rentang hari penuh (tanpa jam): "7 hari terakhir" = 7 hari termasuk hari ini. */
  wholeDays = false,
): { fromMs: number; toMs: number } {
  const now = Math.floor(nowMs / MINUTE) * MINUTE;
  const p = wibParts(now);
  const today = wibMs(p.year, p.month, p.day);
  switch (key) {
    case "today":
      return { fromMs: today, toMs: now };
    case "yesterday":
      return { fromMs: today - DAY, toMs: today - MINUTE };
    case "thisWeek": {
      const weekday = new Date(today + WIB_OFFSET_MS).getUTCDay();
      const back = (weekday - weekStartsOn + 7) % 7;
      return { fromMs: today - back * DAY, toMs: now };
    }
    case "last7Days":
      return { fromMs: wholeDays ? today - 6 * DAY : now - 7 * DAY, toMs: now };
    case "last28Days":
      return { fromMs: wholeDays ? today - 27 * DAY : now - 28 * DAY, toMs: now };
    case "thisMonth":
      return { fromMs: wibMs(p.year, p.month, 1), toMs: now };
    case "lastMonth":
      return { fromMs: wibMs(p.year, p.month - 1, 1), toMs: wibMs(p.year, p.month, 1) - MINUTE };
    case "thisYear":
      return { fromMs: wibMs(p.year, 0, 1), toMs: now };
  }
}

/** Grid bulan 6 × 7 (mulai `weekStartsOn`), termasuk hari bulan sebelum/sesudahnya. */
export function monthGrid(
  year: number,
  month: number,
  weekStartsOn: 0 | 1,
): (CalendarDay & { inMonth: boolean })[] {
  const first = new Date(Date.UTC(year, month, 1));
  const lead = (first.getUTCDay() - weekStartsOn + 7) % 7;
  const cells: (CalendarDay & { inMonth: boolean })[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(Date.UTC(year, month, 1 - lead + i));
    cells.push({
      year: d.getUTCFullYear(),
      month: d.getUTCMonth(),
      day: d.getUTCDate(),
      inMonth: d.getUTCMonth() === month,
    });
  }
  return cells;
}

/**
 * Rentang dari draf pemilih. Akhir di masa depan dipotong ke "sekarang".
 * Galat: akhir tidak sesudah awal, awal di masa depan, atau lebih dari 1 tahun.
 */
export function checkRange(
  fromMs: number,
  toMs: number,
  nowMs: number,
): { fromMs: number; toMs: number } | { errorKey: MessageKey } {
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) return { errorKey: "picker.errorIncomplete" };
  if (fromMs >= nowMs) return { errorKey: "history.startError" };
  const end = Math.min(toMs, nowMs);
  if (end <= fromMs) return { errorKey: "picker.errorOrder" };
  if (end - fromMs > MAX_SPAN_MS) return { errorKey: "picker.errorTooLong" };
  return { fromMs, toMs: end };
}

/** Jam untuk pilihan jam: 24 jam (id, "08") atau 12 jam (en, "8 AM"). */
export function hourLabel(hour: number, locale: "id" | "en"): string {
  if (locale === "id") return String(hour).padStart(2, "0");
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12} ${hour < 12 ? "AM" : "PM"}`;
}

/** Teks tombol pemilih: "7 Des 2026 08:00 – 10 Des 2026 09:13" (en memakai AM/PM). */
export function rangeButtonText(fromMs: number, toMs: number, locale: "id" | "en"): string {
  return `${dateTimeText(fromMs, locale)} – ${dateTimeText(toMs, locale)}`;
}

export function dateTimeText(ms: number, locale: "id" | "en"): string {
  const date = new Intl.DateTimeFormat(locale === "id" ? "id-ID" : "en-US", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(ms);
  return `${date} ${clockText(ms, locale)}`;
}

/** Jam:menit WIB: "13:05" (id, 24 jam) atau "1:05 PM" (en). */
export function clockText(ms: number, locale: "id" | "en"): string {
  const p = wibParts(ms);
  const minute = String(p.minute).padStart(2, "0");
  return locale === "id"
    ? `${String(p.hour).padStart(2, "0")}:${minute}`
    : `${p.hour % 12 === 0 ? 12 : p.hour % 12}:${minute} ${p.hour < 12 ? "AM" : "PM"}`;
}

/** `YYYY-MM-DD` dari hari kalender (dipakai filter tanggal di URL dan API). */
export function isoDay(day: CalendarDay): string {
  return new Date(Date.UTC(day.year, day.month, day.day)).toISOString().slice(0, 10);
}

/** Kebalikan `isoDay`; tanggal yang tidak ada (30 Februari) = null. */
export function parseIsoDay(text: string): CalendarDay | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return null;
  const day = { year: Number(match[1]), month: Number(match[2]) - 1, day: Number(match[3]) };
  return isoDay(day) === text ? day : null;
}

/** "6 Nov 2026 – 20 Nov 2026", atau satu tanggal bila awal dan akhir sama. */
export function dayRangeText(from: CalendarDay, to: CalendarDay, locale: "id" | "en"): string {
  const format = new Intl.DateTimeFormat(locale === "id" ? "id-ID" : "en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const text = (d: CalendarDay) => format.format(Date.UTC(d.year, d.month, d.day));
  return sameDay(from, to) ? text(from) : `${text(from)} – ${text(to)}`;
}

/** Nilai kolom tanggal+jam (`YYYY-MM-DDTHH:mm`, dibaca sebagai WIB) → bagian-bagiannya. */
export function parseDateTimeInput(value: string): WibParts | null {
  const [date, time = ""] = value.split("T");
  const day = parseIsoDay(date);
  const match = /^(\d{2}):(\d{2})/.exec(time);
  if (!day || !match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return hour < 24 && minute < 60 ? { ...day, hour, minute } : null;
}

/** Kebalikan `parseDateTimeInput`. */
export function dateTimeInputValue(parts: WibParts): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${isoDay(parts)}T${pad(parts.hour)}:${pad(parts.minute)}`;
}
