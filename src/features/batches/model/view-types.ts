import { type CalibrationWire } from "../../../shared/calibration/calibration.ts";
import type { ApiSessionStatus } from "../../../shared/dataset/dataset-api.ts";
export interface SessionItem {
  sessionId: string;
  timepointCode: string;
  elapsedHours: number;
  status: ApiSessionStatus;
  warmupDone: boolean;
  cleaningDone: boolean;
  chamberId: string | null;
  deviceId: string | null;
  startedAtUtc?: string;
  endedAtUtc?: string | null;
  durationSeconds?: number | null;
  shrimpTempC: number | null;
  shrimpWeightG: number | null;
  /** Suhu per udang; kosong pada sesi lama. */
  shrimpTemps?: number[];
}

export interface GroupItem {
  groupId: string;
  storageCondition: string;
  coldStorageMode: string;
  chamberId: string | null;
  targetTempC: number | null;
  labTempC: number | null;
  visualCheck: string;
  labWeightBeforeG: number | null;
  labWeightAfterG: number | null;
  sampleShrimpCount: number;
  /** Waktu pengujian diakhiri; null = masih bisa ditambah tahap. */
  endedAtUtc: string | null;
  /** Status kalibrasi dari server; null = belum pernah dimulai grup ini. */
  calibration: CalibrationWire | null;
  sessions: SessionItem[];
}

export interface DeviceItem {
  id: string;
  mqttDeviceId: string;
  name: string;
  chamberId: string | null;
}

export interface PhotoItem {
  url: string;
  caption: string;
  groupId: string | null;
  sessionId: string | null;
}

export interface BatchDetail {
  batchId: string;
  departedAtUtc: string | null;
  departureLocation?: string | null;
  buyerName?: string | null;
  /** Hanya terisi untuk ADMIN. */
  buyerEmail?: string | null;
  shrimpMeasurements?: { no: number; tempC: number | null; lengthCm: number | null; visualCheck: string }[];
  revisionId?: string | null;
  procuredAtUtc: string;
  arrivedAtUtc: string;
  marketSource: string;
  sourceType: string;
  shrimpType: string | null;
  shrimpCount: number;
  totalWeightG: number | null;
  shrimpLengthCm: number | null;
  sizeGrade: number;
  initialCondition: string;
  initialTempC: number | null;
  coolerTempDepartureC: number | null;
  coolerTempMarketC: number | null;
  coolerTempLabC: number | null;
  iceToShrimpRatio: string;
  rejectionNotes: string | null;
  photos: PhotoItem[];
  lockedAt: string | null;
  sampleGroups: GroupItem[];
}
/** Editable observation state; files remain local until upload. */
export type SessionModalState = {
  mode: "create" | "edit";
  captureMode?: "live" | "time_range";
  startTimeWib?: string;
  groupId: string;
  chamberId?: string;
  sessionId?: string;
  timepointCode: string;
  durationMinutes: number;
  shrimpTemps: string[];
  shrimpWeightG: string;
  /** Nilai tersimpan saat modal edit dibuka. */
  original?: { temp: string; weight: string; rows: number; revisionId: string | null };
  photos: File[];
  photoPreviews: string[];
  photoCaptions: string[];
  err: string | null;
  busy: boolean;
};
