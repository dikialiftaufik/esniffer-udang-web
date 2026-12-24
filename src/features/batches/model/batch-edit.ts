/** Koreksi kelompok yang sudah ada: isian dari data server, dan hanya beda yang dikirim. */
import { wibDateTimeLocal } from "../../../shared/dataset/dataset.ts";
import { purchaseAfterStage } from "../../../shared/dataset/stage-order.ts";
import { wibInputToUtcIso } from "../../../shared/time/wib-input.ts";
import { SHRIMP_ROW_FIELD_PATTERN, shrimpRowCount, validateStepA, validateStepB, validateStepC, type WizardErrors } from "./batch-wizard.ts";
import type { BatchDetail } from "./view-types.ts";
import type { FormValues } from "./wizard-state.ts";

const text = (value: unknown): string => (value === null || value === undefined ? "" : String(value));
const time = (iso: string | null): string => (iso ? wibDateTimeLocal(new Date(iso)) : "");

export function batchToFormValues(batch: BatchDetail): FormValues {
  const group = (storage: string) => batch.sampleGroups.find((g) => g.storageCondition === storage);
  const rows = batch.shrimpMeasurements ?? [];
  // Temuan grup yang berbeda tidak boleh disalin ke semua baris: minta dipilih.
  const visuals = new Set(batch.sampleGroups.map((g) => g.visualCheck));
  return {
    departedAt: time(batch.departedAtUtc),
    procuredAt: time(batch.procuredAtUtc),
    arrivedAt: time(batch.arrivedAtUtc),
    departureLocation: text(batch.departureLocation),
    buyerName: text(batch.buyerName),
    buyerEmail: text(batch.buyerEmail),
    coolerDeparture: text(batch.coolerTempDepartureC),
    coolerMarket: text(batch.coolerTempMarketC),
    coolerLab: text(batch.coolerTempLabC),
    marketSource: batch.marketSource,
    sourceType: batch.sourceType,
    shrimpType: text(batch.shrimpType),
    shrimpCount: text(batch.shrimpCount),
    totalWeightG: text(batch.totalWeightG),
    initialCondition: batch.initialCondition,
    visualCheck: visuals.size > 1 && !rows.length ? "" : (batch.sampleGroups[0]?.visualCheck ?? "normal"),
    deviationAck: false,
    sampleShrimpCountRoomTemp: text(group("room_temp")?.sampleShrimpCount),
    sampleShrimpCountCold: text(group("cold")?.sampleShrimpCount),
    shrimpTemperatures: rows.map((r) => text(r.tempC)),
    shrimpLengths: rows.map((r) => text(r.lengthCm)),
    shrimpVisuals: rows.map((r) => r.visualCheck),
  };
}

const rowsOf = (v: FormValues) => {
  const count = shrimpRowCount(v.shrimpCount);
  return Array.from({ length: count }, (_, i) => [
    v.shrimpTemperatures[i] ?? "",
    v.shrimpLengths[i] ?? "",
    v.shrimpVisuals[i] || v.visualCheck,
  ]);
};

/** Baris kosong hasil mengetik jumlah udang tidak dianggap isian. */
const rowContent = (v: FormValues) =>
  [v.shrimpTemperatures, v.shrimpLengths, v.shrimpVisuals ?? []]
    .map((list) => list.join("|").replace(/\|+$/, ""))
    .join(";");

const rowsChanged = (a: FormValues, b: FormValues) =>
  rowContent(a) !== rowContent(b) || (a.shrimpTemperatures.length > 0 && a.shrimpCount !== b.shrimpCount);

const number = (value: string) => (value.trim() === "" ? null : Number(value));
const trimmed = (value: string) => value.trim() || null;
const instant = (value: string) => (value ? wibInputToUtcIso(value) : null);

const FIELDS: ReadonlyArray<[keyof FormValues, string, (value: string) => unknown]> = [
  ["departedAt", "departedAtUtc", instant],
  ["procuredAt", "procuredAtUtc", instant],
  ["arrivedAt", "arrivedAtUtc", instant],
  ["departureLocation", "departureLocation", trimmed],
  ["buyerName", "buyerName", trimmed],
  ["buyerEmail", "buyerEmail", trimmed],
  ["marketSource", "marketSource", (v) => v.trim()],
  ["sourceType", "sourceType", (v) => v],
  ["shrimpType", "shrimpType", trimmed],
  ["shrimpCount", "shrimpCount", number],
  ["totalWeightG", "totalWeightG", number],
  ["initialCondition", "initialCondition", (v) => v],
  ["coolerDeparture", "coolerTempDepartureC", number],
  ["coolerMarket", "coolerTempMarketC", number],
  ["coolerLab", "coolerTempLabC", number],
];

/** Body `PATCH`: field yang tidak diubah tidak dikirim, jadi nilai lama utuh. */
export function buildPatch(initial: FormValues, values: FormValues): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  for (const [field, key, convert] of FIELDS)
    if (initial[field] !== values[field]) patch[key] = convert(String(values[field]));
  if (patch.departedAtUtc !== undefined || patch.procuredAtUtc !== undefined || patch.arrivedAtUtc !== undefined)
    patch.deviationAcknowledged = values.deviationAck;
  if (rowsChanged(initial, values))
    patch.shrimpMeasurements = rowsOf(values).map(([temp, length, visual], i) => ({
      no: i + 1,
      tempC: number(temp),
      lengthCm: number(length),
      visualCheck: visual,
    }));
  const grouping: Record<string, number | null> = {};
  for (const key of ["sampleShrimpCountRoomTemp", "sampleShrimpCountCold"] as const)
    if (initial[key] !== values[key]) grouping[key] = number(values[key]);
  if (Object.keys(grouping).length) patch.grouping = grouping;
  return patch;
}

const allErrors = (v: FormValues): WizardErrors => ({ ...validateStepA(v), ...validateStepB(v), ...validateStepC(v) });

/** Jam pembelian yang diubah tidak boleh melewati tahap pengujian yang sudah tercatat. */
export function purchaseTimeError(batch: BatchDetail, initial: FormValues, values: FormValues): WizardErrors {
  if (initial.procuredAt === values.procuredAt || !values.procuredAt) return {};
  const procured = Date.parse(wibInputToUtcIso(values.procuredAt) ?? "");
  const early = batch.sampleGroups
    .flatMap((g) => g.sessions ?? [])
    .filter((s) => s.startedAtUtc && Date.parse(s.startedAtUtc) < procured)
    .sort((a, b) => Date.parse(a.startedAtUtc!) - Date.parse(b.startedAtUtc!))[0];
  return early ? { procuredAt: purchaseAfterStage(early.timepointCode) } : {};
}

/** Galat yang sudah ada sebelum diubah tidak menghalangi: data lama boleh tetap kosong. */
export function editErrors(initial: FormValues, values: FormValues): WizardErrors {
  const before = allErrors(initial);
  const rows = rowsChanged(initial, values);
  return Object.fromEntries(
    Object.entries(allErrors(values)).filter(([key, message]) => {
      if (SHRIMP_ROW_FIELD_PATTERN.test(key)) return rows;
      return initial[key as keyof FormValues] !== values[key as keyof FormValues] || before[key] !== message;
    }),
  );
}
