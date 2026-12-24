import type { DeliveryQuality } from "../../../shared/telemetry/delivery-quality.ts";
import type { ApiSessionStatus } from "../../../shared/dataset/dataset-api.ts";

/** Urutan sama dengan `CARD_ORDER` kartu chamber (fitur lain tidak boleh diimpor). */
export const GAS_SENSORS = ["mq137", "mq136", "mq4"] as const;
export const CLIMATE_SENSORS = ["temperature", "humidity"] as const;
export type GasSensor = (typeof GAS_SENSORS)[number];
export type ClimateSensor = (typeof CLIMATE_SENSORS)[number];
export type ResultSensor = GasSensor | ClimateSensor;

/** Lama fase baseline yang diarsir pada grafik. */
export const BASELINE_SECONDS = 120;

export type ResultPoint = { seconds: number; measuredAt: string } & Record<ResultSensor, number | null>;

type SensorValues = Record<ResultSensor, number | null>;
type GasValues = Record<GasSensor, number | null>;

/** Bentuk `data` dari `GET /sessions/{id}/readings` yang dipakai halaman Hasil. */
export interface SessionResult {
  session: {
    sessionId: string;
    groupId: string;
    batchId: string;
    timepointCode: string;
    elapsedHours: number;
    startedAtUtc: string;
    endedAtUtc: string | null;
    durationSeconds: number | null;
    shrimpTempC: number | null;
    shrimpWeightG: number | null;
    status: ApiSessionStatus;
    chamber: { name: string } | null;
    device: { mqttDeviceId: string; name: string } | null;
    photos: { id: string; url: string; caption: string }[];
  };
  metrics: {
    totalReadings: number;
    baselineCount: number;
    sampleCount: number;
    baseline: GasValues;
    peak: GasValues;
    delta: GasValues;
    /** Fase sampel saja. */
    min: SensorValues;
    max: SensorValues;
    avg: SensorValues;
  };
  quality: DeliveryQuality | null;
  readings: ResultPoint[];
}
