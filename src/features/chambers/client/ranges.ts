/**
 * Model rentang dan jendela waktu dashboard chamber. Kartu, tile statistik,
 * grafik, dan tabel memakai satu jendela yang sama dari `resolveWindow`.
 * Modul murni (tanpa React) agar mudah diuji.
 */

const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const RANGE_KEYS = [
  "1m", "3m", "5m", "15m",
  "1h", "4h", "16h",
  "1d", "3d", "1w", "4w", "1mo",
  "3mo", "6mo", "1y",
] as const;
export type RangeKey = (typeof RANGE_KEYS)[number];

export const DEFAULT_RANGE: RangeKey = "15m";

/** Kelompok pilihan rentang; `labelKey` adalah kunci kamus i18n. */
export const RANGE_GROUPS = [
  { labelKey: "range.groupMinutes", ranges: ["1m", "3m", "5m", "15m"] },
  { labelKey: "range.groupHours", ranges: ["1h", "4h", "16h"] },
  { labelKey: "range.groupDays", ranges: ["1d", "3d", "1w", "4w", "1mo"] },
  { labelKey: "range.groupMonths", ranges: ["3mo", "6mo", "1y"] },
] as const satisfies readonly { labelKey: string; ranges: readonly RangeKey[] }[];

const RANGE_MS: Record<RangeKey, number> = {
  "1m": MINUTE,
  "3m": 3 * MINUTE,
  "5m": 5 * MINUTE,
  "15m": 15 * MINUTE,
  "1h": HOUR,
  "4h": 4 * HOUR,
  "16h": 16 * HOUR,
  "1d": DAY,
  "3d": 3 * DAY,
  "1w": 7 * DAY,
  "4w": 28 * DAY,
  "1mo": 30 * DAY,
  "3mo": 90 * DAY,
  "6mo": 182 * DAY,
  "1y": 365 * DAY,
};

export function rangeMs(key: RangeKey): number {
  return RANGE_MS[key];
}

/** Nilai rentang dari URL; `24h` (nama lama) dibaca `1d`. */
export function parseRange(raw: string | null): RangeKey {
  if (raw === "24h") return "1d";
  return RANGE_KEYS.find((key) => key === raw) ?? DEFAULT_RANGE;
}

export type Bucket = "500ms" | "5s" | "30s" | "1m" | "5m";

/** Resolusi data per durasi; server menolak lebih dari 172.800 bucket. */
export function bucketFor(ms: number): { bucket: Bucket; stepMs: number } {
  if (ms <= DAY) return { bucket: "500ms", stepMs: 500 };
  if (ms <= 7 * DAY) return { bucket: "5s", stepMs: 5 * SECOND };
  if (ms <= 30 * DAY) return { bucket: "30s", stepMs: 30 * SECOND };
  if (ms <= 92 * DAY) return { bucket: "1m", stepMs: MINUTE };
  return { bucket: "5m", stepMs: 5 * MINUTE };
}

const AXIS_STEPS = [
  10 * SECOND, 30 * SECOND,
  MINUTE, 2 * MINUTE, 5 * MINUTE, 10 * MINUTE, 30 * MINUTE,
  HOUR, 2 * HOUR, 3 * HOUR, 6 * HOUR, 12 * HOUR,
  DAY, 2 * DAY, 4 * DAY, 7 * DAY, 15 * DAY, 30 * DAY, 60 * DAY,
];

/**
 * Jarak tick sumbu X: langkah terkecil yang membagi durasi kurang dari 9 kali,
 * sehingga tiap rentang di atas mendapat 5–9 tick. Penyejajaran ke jam WIB
 * dilakukan `axisTicks`.
 */
export function axisStepMs(ms: number): number {
  return AXIS_STEPS.find((step) => ms / step < 9) ?? AXIS_STEPS[AXIS_STEPS.length - 1];
}

/** Data lebih tua dari ini dianggap basi: jendela live berhenti di data terakhir. */
const STALE_AFTER_MS = 15 * SECOND;

export interface TimeWindow {
  fromMs: number;
  toMs: number;
  anchor: "now" | "last-data" | "pinned";
}

export function resolveWindow(a: {
  mode: "live" | "history";
  rangeMs: number;
  startMs: number | null;
  nowMs: number;
  lastDataMs: number | null;
}): TimeWindow {
  if (a.mode === "history") {
    const fromMs = a.startMs ?? a.nowMs - a.rangeMs;
    return { fromMs, toMs: fromMs + a.rangeMs, anchor: "pinned" };
  }
  if (a.lastDataMs !== null && a.nowMs - a.lastDataMs > STALE_AFTER_MS) {
    return { fromMs: a.lastDataMs - a.rangeMs, toMs: a.lastDataMs, anchor: "last-data" };
  }
  return { fromMs: a.nowMs - a.rangeMs, toMs: a.nowMs, anchor: "now" };
}
