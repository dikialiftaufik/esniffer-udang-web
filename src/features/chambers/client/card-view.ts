/**
 * Model tampilan kartu sensor dari statistik rentang. Murni tanpa React.
 *
 * Aturan yang dijaga di sini: data kosong tetap null (bukan nol), dan status
 * kesegaran hanya saat ada sesi pengukuran di chamber, dari median MQ-137 30
 * detik terakhir (bukan nilai terakhir yang berkedip). Status itu milik sampel,
 * jadi semua kartu menampilkan status yang sama; gauge hanya pada MQ-137.
 */

import {
  MQ137_GAUGE_MAX,
  classifyMq137,
  type FreshnessStatus,
  type MetricKey,
} from "../../../shared/dataset/freshness-reference.ts";
import type { ChamberContext } from "../../../shared/telemetry/context.ts";
import { changeOf, type MetricSummary } from "../../../shared/telemetry/summary.ts";

export type CardBadge =
  | FreshnessStatus
  /** Tanpa sesi pengukuran: tidak ada sampel yang dinilai, badge tidak tampil. */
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
  /** Posisi penanda gauge (persen); hanya MQ-137 yang punya status. */
  gaugePercent: number | null;
}

const GAUGE_MIN_PERCENT = 2;
const GAUGE_MAX_PERCENT = 98;

interface CardViewInput {
  metric: MetricKey;
  summary: MetricSummary;
  /** Kualitas pembacaan terbaru; null = belum ada pembacaan. */
  quality: string | null;
  /** Null = belum termuat, dibaca sama dengan tanpa sesi. */
  context: ChamberContext | null;
  mq137Median30s: number | null;
  /**
   * Akhir jendela halaman (epoch ms). Sesi harus masih berjalan sesudahnya:
   * status tidak boleh bertahan melewati akhir sesi saat /context basi/gagal.
   */
  windowEndMs: number;
}

function directionOf(change: number | null): CardView["direction"] {
  if (change === null) return null;
  if (change > 0) return "up";
  if (change < 0) return "down";
  return "flat";
}

/**
 * Prioritas badge: kualitas terbaru ≠ OK → sensorError; rentang tanpa nilai →
 * noData; tanpa sesi yang masih berjalan di akhir jendela → none (tidak ada
 * sampel yang dinilai); selain itu status sampel dari `classifyMq137(median)`.
 * Tanpa median yang terbatas tidak ada status (MQ-137 noData, kartu lain none),
 * karena NaN akan terbaca "busuk".
 */
function badgeOf(input: CardViewInput): Pick<CardView, "badge" | "gaugePercent"> {
  const { metric, summary, quality, context, mq137Median30s, windowEndMs } = input;
  if (quality !== null && quality !== "OK")
    return { badge: "sensorError", gaugePercent: null };
  if (summary.count === 0) return { badge: "noData", gaugePercent: null };
  const session = context?.activeSession;
  if (!session || !(Date.parse(session.endsAtUtc) > windowEndMs))
    return { badge: "none", gaugePercent: null };
  if (mq137Median30s === null || !Number.isFinite(mq137Median30s))
    return { badge: metric === "mq137" ? "noData" : "none", gaugePercent: null };
  if (metric !== "mq137") return { badge: classifyMq137(mq137Median30s), gaugePercent: null };
  const percent = (mq137Median30s / MQ137_GAUGE_MAX) * 100;
  return {
    badge: classifyMq137(mq137Median30s),
    gaugePercent: Math.min(GAUGE_MAX_PERCENT, Math.max(GAUGE_MIN_PERCENT, percent)),
  };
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
    ...badgeOf(input),
  };
}
