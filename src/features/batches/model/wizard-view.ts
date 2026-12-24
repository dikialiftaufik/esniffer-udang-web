/** Aturan tampilan wizard v2: status tahap, kunci persiapan sesi, teks. Fungsi murni. */
import type { MessageKey } from "../../../client/i18n/translate.ts";
import { calibrationStepState, type CalibrationRun } from "../../../shared/calibration/calibration.ts";
import { transportDurationMs } from "../../../shared/dataset/dataset.ts";
import { parseWibInput } from "../../../shared/time/wib-input.ts";

export type StageStatus = "empty" | "active" | "filled" | "error";

export function formStageStatus(stage: {
  touched: boolean;
  errors: number;
  current: boolean;
  passed: boolean;
}): StageStatus {
  if (stage.errors > 0) return "error";
  if (stage.current) return "active";
  if (stage.passed) return "filled";
  return stage.touched ? "active" : "empty";
}

export function testStageStatus(
  sessions: readonly { status: string }[],
  current: boolean,
): StageStatus {
  const has = (...statuses: string[]) => sessions.some((s) => statuses.includes(s.status));
  if (has("open")) return "active";
  if (has("complete", "locked")) return "filled";
  if (has("incomplete")) return "error";
  return current ? "active" : "empty";
}

export function travelDuration(
  departedAt: string,
  arrivedAt: string,
): { hours: number; minutes: number } | null {
  const from = parseWibInput(departedAt).date;
  const to = parseWibInput(arrivedAt).date;
  return from && to ? durationBetween(from, to) : null;
}

/** Selang dua waktu; `null` bila tidak maju. */
export function durationBetween(from: Date, to: Date): { hours: number; minutes: number } | null {
  const minutes = Math.round(transportDurationMs(from, to) / 60_000);
  return minutes > 0 ? { hours: Math.floor(minutes / 60), minutes: minutes % 60 } : null;
}

export type CalibrationCard = "locked" | "ready" | "running" | "done";

export interface PrepState {
  chamber: "todo" | "done";
  calib1: CalibrationCard;
  calib2: CalibrationCard;
  sessionEnabled: boolean;
}

/** Ruang deteksi → kalibrasi 1 → kalibrasi 2 → sesi; tidak boleh melompat. */
export function prepState(input: {
  chamberSaved: boolean;
  run: CalibrationRun | null;
  nowMs: number;
}): PrepState {
  const card = (index: number, unlocked: boolean): CalibrationCard => {
    if (!unlocked) return "locked";
    const state = calibrationStepState(input.run, index, input.nowMs);
    return state === "idle" ? "ready" : state;
  };
  const calib1 = card(0, input.chamberSaved);
  const calib2 = card(1, calib1 === "done");
  return {
    chamber: input.chamberSaved ? "done" : "todo",
    calib1,
    calib2,
    sessionEnabled: calib2 === "done",
  };
}

export function defaultCaption(
  kind: "suhu" | "berat",
  shrimpNo: number,
  storage: "room_temp" | "cold",
  stage = 1,
): string {
  return `${kind}-udang${shrimpNo}-tahap${stage}-${storage === "cold" ? "sd" : "sr"}`;
}

export function flattenSlots(slots: readonly { file: File | null; caption: string }[]): {
  photos: File[];
  photoCaptions: string[];
} {
  const filled = slots.filter((s): s is { file: File; caption: string } => s.file !== null);
  return { photos: filled.map((s) => s.file), photoCaptions: filled.map((s) => s.caption) };
}

/** Pesan validator (bahasa Indonesia) → kunci kamus. */
const ERROR_KEYS: ReadonlyArray<[RegExp, MessageKey]> = [
  [/^Wajib diisi\.$/, "wizard.error.required"],
  [/^Harus berupa angka\.$/, "wizard.error.number"],
  [/kapasitas kolom/, "wizard.error.capacity"],
  [/bilangan bulat minimal 1/, "wizard.error.count"],
  [/di luar jendela/, "wizard.error.window"],
  [/^Maksimal 100 karakter\.$/, "wizard.error.maxText"],
  [/^Wajib dipilih\.$/, "wizard.error.select"],
  [/beli harus setelah/, "wizard.error.purchaseOrder"],
  [/Vaname atau Windu/, "wizard.error.species"],
  [/per ekor\.$/, "wizard.error.rowLimit"],
  [/sampai 2000 gram/, "wizard.error.weight"],
  [/tiba harus setelah/, "wizard.error.arrivalOrder"],
  [/Melebihi 3 jam/, "wizard.error.duration"],
  [/alamat email/, "wizard.error.email"],
  [/di masa depan/, "wizard.error.future"],
  [/angka desimal/, "wizard.error.decimals"],
  [/^Harus lebih dari 0\.$/, "wizard.error.positive"],
  [/^Minimal 2 ekor/, "wizard.error.minShrimp"],
  [/^Total kedua kelompok/, "wizard.error.groupTotal"],
  [/Format tanggal/, "wizard.error.date"],
];

export function errorKey(message: string): MessageKey | null {
  return ERROR_KEYS.find(([pattern]) => pattern.test(message))?.[1] ?? null;
}
