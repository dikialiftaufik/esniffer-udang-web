/**
 * Label pendek panjang rentang untuk teks kartu ("15 mnt", "1 jam", "3 hari").
 * Murni tanpa React; terjemahan disuntikkan lewat `t`.
 */

import type { MessageKey } from "../../../client/i18n/translate.ts";
import type { RangeKey } from "./ranges.ts";

type Translate = (key: MessageKey, params?: Record<string, string | number>) => string;

/**
 * Gaya `short` (kartu): menit dan jam memakai singkatan (`interval.*`). Gaya
 * `long` (panel, pemilih rentang): kata lengkap untuk semua satuan. Hari ke atas
 * selalu kata lengkap (`range.*`) yang membedakan tunggal dan jamak ("1 day",
 * "3 days").
 */
export function rangeLabel(
  range: RangeKey,
  t: Translate,
  style: "short" | "long" = "short",
): string {
  const match = /^(\d+)(mo|m|h|d|w|y)$/.exec(range);
  if (!match) return range;
  const count = Number(match[1]);
  const plural = count === 1 ? 0 : 1;
  const long = style === "long";
  switch (match[2]) {
    case "m":
      if (long) return t(plural ? "range.minutes" : "range.minute", { count });
      return t("interval.minutes", { value: count });
    case "h":
      if (long) return t(plural ? "range.hours" : "range.hour", { count });
      return t("interval.hours", { value: count });
    case "d":
      return t(plural ? "range.days" : "range.day", { count });
    case "w":
      return t(plural ? "range.weeks" : "range.week", { count });
    case "mo":
      return t(plural ? "range.months" : "range.month", { count });
    default:
      return t("range.year", { count });
  }
}
