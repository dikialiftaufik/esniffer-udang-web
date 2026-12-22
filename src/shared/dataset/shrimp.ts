export const SHRIMP_TYPES = [
  { value: "vaname", label: "Vaname" },
  { value: "windu", label: "Windu" },
] as const;

export type ShrimpTypeCode = (typeof SHRIMP_TYPES)[number]["value"];

export function isShrimpType(value: unknown): value is ShrimpTypeCode {
  return SHRIMP_TYPES.some((type) => type.value === value);
}

import type { ApiVisualCheck } from "./dataset-api.ts";

/** Data satu ekor saat kedatangan; `no` mulai dari 1. */
export interface ShrimpRow {
  no: number;
  tempC: number | null;
  lengthCm: number | null;
  visualCheck: ApiVisualCheck;
}

export const MAX_SHRIMP_ROWS = 1000;

const VISUAL_BY_SEVERITY = ["mixed_species", "damaged", "melanosis", "normal"] as const;

/** Temuan satu kelompok = temuan terberat di antara ekornya. */
export function summarizeVisual(values: readonly ApiVisualCheck[]): ApiVisualCheck {
  return VISUAL_BY_SEVERITY.find((v) => values.includes(v)) ?? "normal";
}
