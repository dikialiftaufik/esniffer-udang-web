/**
 * Referensi indikasi kesegaran udang untuk dashboard. Murni tanpa I/O.
 *
 * Sumber: dua tabel ambang (suhu ruang dan suhu dingin) dari product owner.
 * Ini bukan hasil model ML maupun uji laboratorium. MQ-137 adalah satu-satunya
 * penentu status; sensor lain hanya pembanding.
 *
 * Rentang waktu kolom tabel:
 * - Suhu ruang:  segar 0–6 jam, dapat dikonsumsi ±12 jam, busuk ≥18 jam.
 * - Suhu dingin: segar 0–48 jam, dapat dikonsumsi >48 jam–6 hari, busuk ≥7 hari.
 *
 * Ketepatan ambang MQ-137 terhadap median tiap sesi yang sudah direkam:
 * suhu ruang 14 dari 17 sesi, suhu dingin 9 dari 13 sesi.
 *
 * Keterbatasan:
 * - Di suhu dingin, ketiga sesi yang seharusnya "dapat dikonsumsi" (H60, H60,
 *   H72) terbaca "segar", dan batch 1 H0 (median 654) terbaca "busuk".
 * - Rentang "busuk" suhu dingin selain MQ-137 belum ada datanya: pengujian
 *   berhenti di H72, tanpa sampel berumur ≥7 hari. Sel tetap `null` sampai ada
 *   pengujian H168+.
 * - Rentang sensor selain MQ-137 saling tumpang tindih, sehingga tidak bisa
 *   menentukan status.
 */

export type FreshnessStatus = "fresh" | "edible" | "spoiled";
export type MetricKey = "mq137" | "mq136" | "mq4" | "temp" | "hum";
/** Nilainya sama dengan enum Prisma `StorageCondition`. */
export type StorageKind = "ROOM_TEMP" | "COLD";

/** `null` pada tabel berarti "Belum ada data". */
type MetricReference = Record<
  FreshnessStatus,
  { min: number; max: number } | null
>;

/** Penentu status; ambangnya sama untuk suhu ruang dan suhu dingin. */
const MQ137_REFERENCE = {
  fresh: { min: 0, max: 500 },
  edible: { min: 501, max: 600 },
  spoiled: { min: 601, max: 4095 },
};

/** MQ dalam satuan ADC mentah, `temp` °C (chamber), `hum` %RH. */
export const FRESHNESS_REFERENCE: Record<
  StorageKind,
  Record<MetricKey, MetricReference>
> = {
  ROOM_TEMP: {
    mq137: MQ137_REFERENCE,
    mq136: {
      fresh: { min: 972, max: 1031 },
      edible: { min: 971, max: 1033 },
      spoiled: { min: 969, max: 1032 },
    },
    mq4: {
      fresh: { min: 725, max: 2080 },
      edible: { min: 613, max: 2452 },
      spoiled: { min: 549, max: 4095 },
    },
    temp: {
      fresh: { min: 31.8, max: 34.5 },
      edible: { min: 31.4, max: 32.8 },
      spoiled: { min: 30.4, max: 33.4 },
    },
    hum: {
      fresh: { min: 55.9, max: 62.2 },
      edible: { min: 61.3, max: 67.0 },
      spoiled: { min: 59.6, max: 72.7 },
    },
  },
  COLD: {
    mq137: MQ137_REFERENCE,
    mq136: {
      fresh: { min: 967, max: 1035 },
      edible: { min: 965, max: 1026 },
      spoiled: null,
    },
    mq4: {
      fresh: { min: 1874, max: 3344 },
      edible: { min: 1487, max: 2472 },
      spoiled: null,
    },
    temp: {
      fresh: { min: 29.7, max: 32.9 },
      edible: { min: 29.9, max: 33.3 },
      spoiled: null,
    },
    hum: {
      fresh: { min: 48.1, max: 63.6 },
      edible: { min: 53.6, max: 58.2 },
      spoiled: null,
    },
  },
};

/** Ujung skala gauge MQ-137 (ADC). */
export const MQ137_GAUGE_MAX = 1000;

/**
 * Status dari pembacaan MQ-137. Hanya batas atas yang dibandingkan agar nilai
 * pecahan di antara dua rentang (mis. 500.5) tetap terklasifikasi.
 */
export function classifyMq137(value: number): FreshnessStatus {
  if (value <= MQ137_REFERENCE.fresh.max) return "fresh";
  if (value <= MQ137_REFERENCE.edible.max) return "edible";
  return "spoiled";
}
