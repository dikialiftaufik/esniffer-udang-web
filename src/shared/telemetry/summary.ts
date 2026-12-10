/**
 * Kontrak statistik rentang (`GET /api/v1/chambers/{id}/summary`). Murni tanpa
 * I/O, dipakai server dan browser.
 */

import type { MetricKey } from "../dataset/freshness-reference.ts";

export interface Point {
  value: number;
  at: string;
}

/** `null` berarti tidak ada data, bukan nol. */
export interface MetricSummary {
  count: number;
  first: Point | null;
  last: Point | null;
  min: Point | null;
  max: Point | null;
  avg: number | null;
}

export interface RangeSummary {
  from: string;
  to: string;
  rows: number;
  metrics: Record<MetricKey, MetricSummary>;
  mq137Median30s: number | null;
}

/** Selisih nilai akhir dan awal; null bila nilainya kurang dari dua. */
export function changeOf(s: MetricSummary): number | null {
  if (s.count < 2 || !s.first || !s.last) return null;
  return s.last.value - s.first.value;
}

/** Perubahan relatif terhadap nilai awal, dalam persen. */
export function percentChange(s: MetricSummary): number | null {
  const change = changeOf(s);
  if (change === null || !s.first || s.first.value === 0) return null;
  return (change / s.first.value) * 100;
}
