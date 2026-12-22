/**
 * Model tampilan kartu sensor dari statistik rentang. Murni tanpa React.
 *
 * Kartu hanya menyajikan pengukuran: nilai, perubahan, dan keadaan data
 * (sensor error, tidak ada data). Kartu tidak menilai kesegaran (Segar,
 * Dapat dikonsumsi, Busuk) dan tidak menggambar rentang status; penilaian itu
 * milik sesi pengujian di halaman Batch. Data kosong tetap null (bukan nol).
 */

import { changeOf, type MetricSummary } from "../../../shared/telemetry/summary.ts";

export type CardBadge =
  /** Data normal: tidak ada badge. */
  | "none"
  | "sensorError"
  | "noData";

export interface CardView {
  /** Nilai terakhir di rentang; null bila rentang tanpa nilai. */
  value: number | null;
  /** Akhir dikurangi awal rentang; null bila kurang dari dua nilai. */
  change: number | null;
  direction: "up" | "down" | "flat" | null;
  /** Angka berasal dari pembacaan valid terakhir, bukan pembacaan terbaru. */
  isLastValid: boolean;
  lastValidAt: string | null;
  badge: CardBadge;
}

interface CardViewInput {
  summary: MetricSummary;
  /** Kualitas pembacaan terbaru; null = belum ada pembacaan. */
  quality: string | null;
}

function directionOf(change: number | null): CardView["direction"] {
  if (change === null) return null;
  if (change > 0) return "up";
  if (change < 0) return "down";
  return "flat";
}

/** Prioritas badge: kualitas terbaru ≠ OK → sensorError; rentang tanpa nilai → noData; selain itu tidak ada. */
function badgeOf({ summary, quality }: CardViewInput): CardBadge {
  if (quality !== null && quality !== "OK") return "sensorError";
  return summary.count === 0 ? "noData" : "none";
}

export function cardView(input: CardViewInput): CardView {
  const { summary, quality } = input;
  const change = changeOf(summary);
  const value = summary.last?.value ?? null;
  const isLastValid = value !== null && quality !== null && quality !== "OK";
  return {
    value,
    change,
    direction: directionOf(change),
    isLastValid,
    lastValidAt: isLastValid ? (summary.last?.at ?? null) : null,
    badge: badgeOf(input),
  };
}
