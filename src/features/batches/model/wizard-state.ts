import type { DraftPayload } from "../../../shared/dataset/batch-draft.ts";
import { wibDateTimeLocal } from "../../../shared/dataset/dataset.ts";
export /**
 * Isian wizard batch baru. Suhu awal & panjang udang tidak lagi berupa isian
 * bebas: keduanya diturunkan dari pengukuran per ekor (lihat
 * `ShrimpMeasurementFields`), jadi state menyimpan baris pengukurannya.
 */
interface FormValues {
  departedAt: string;
  departureLocation: string;
  buyerName: string;
  buyerEmail: string;
  coolerDeparture: string;
  procuredAt: string;
  arrivedAt: string;
  marketSource: string;
  sourceType: string;
  shrimpType: string;
  shrimpCount: string;
  totalWeightG: string;
  initialCondition: string;
  visualCheck: string;
  coolerMarket: string;
  coolerLab: string;
  deviationAck: boolean;
  sampleShrimpCountRoomTemp: string;
  sampleShrimpCountCold: string;
  shrimpTemperatures: string[];
  shrimpLengths: string[];
  /** Temuan visual per ekor; baris kosong memakai `visualCheck`. */
  shrimpVisuals: string[];
}
export const defaults = (): FormValues => ({
  departedAt: wibDateTimeLocal(new Date()),
  procuredAt: wibDateTimeLocal(new Date()),
  arrivedAt: wibDateTimeLocal(new Date()),
  departureLocation: "",
  buyerName: "",
  buyerEmail: "",
  coolerDeparture: "",
  marketSource: "",
  sourceType: "market",
  shrimpType: "",
  shrimpCount: "10",
  totalWeightG: "",
  initialCondition: "dead",
  visualCheck: "normal",
  coolerMarket: "",
  coolerLab: "",
  deviationAck: false,
  sampleShrimpCountRoomTemp: "4",
  sampleShrimpCountCold: "4",
  shrimpTemperatures: [],
  shrimpLengths: [],
  shrimpVisuals: [],
});
export /** Ambil hanya string dari payload draf (isian draf tidak dipercaya mentah). */
const stringArray = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
export /** Panjangkan daftar pengukuran sampai jumlah ekor; tidak pernah memangkas isian. */
function padRows(rows: readonly string[], count: number): string[] {
  const next = [...rows];
  while (next.length < count) next.push("");
  return next;
}
export /**
 * Isian form → payload draf. Hanya field yang dikenal kontrak `DraftPayload`
 * (lihat src/shared/dataset/batch-draft.ts); server menyaring ulang, jadi field asing tidak
 * pernah tersimpan.
 */
function valuesToPayload(
  values: FormValues,
  batchCaptions: string[],
  groupingCaptions: string[],
  departureCaptions: string[] = [],
  photoIds: { departure?: string[]; batch?: string[]; grouping?: string[] } = {},
): DraftPayload {
  return {
    departedAt: values.departedAt,
    departureLocation: values.departureLocation,
    buyerName: values.buyerName,
    buyerEmail: values.buyerEmail,
    coolerDeparture: values.coolerDeparture,
    procuredAt: values.procuredAt,
    arrivedAt: values.arrivedAt,
    marketSource: values.marketSource,
    sourceType: values.sourceType,
    shrimpType: values.shrimpType,
    shrimpCount: values.shrimpCount,
    totalWeightG: values.totalWeightG,
    initialCondition: values.initialCondition,
    visualCheck: values.visualCheck,
    coolerMarket: values.coolerMarket,
    coolerLab: values.coolerLab,
    sampleShrimpCountRoomTemp: values.sampleShrimpCountRoomTemp,
    sampleShrimpCountCold: values.sampleShrimpCountCold,
    shrimpTemperatures: values.shrimpTemperatures,
    shrimpLengths: values.shrimpLengths,
    shrimpVisuals: values.shrimpVisuals,
    departureCaptions,
    deviationAck: values.deviationAck,
    batchCaptions,
    groupingCaptions,
    departurePhotoIds: photoIds.departure ?? [],
    batchPhotoIds: photoIds.batch ?? [],
    groupingPhotoIds: photoIds.grouping ?? [],
  };
}
export /** Payload draf → isian form, dengan nilai bawaan untuk field yang tidak ada. */
function valuesFromPayload(payload: DraftPayload): FormValues {
  const base = defaults();
  const saved = payload as Record<string, unknown>;
  for (const key of Object.keys(base) as (keyof FormValues)[]) {
    if (
      key === "deviationAck" ||
      key === "shrimpTemperatures" ||
      key === "shrimpLengths" ||
      key === "shrimpVisuals"
    )
      continue;
    if (typeof saved[key] === "string")
      (base as unknown as Record<string, unknown>)[key] = saved[key];
  }
  base.deviationAck = saved.deviationAck === true;
  base.shrimpTemperatures = stringArray(saved.shrimpTemperatures);
  base.shrimpLengths = stringArray(saved.shrimpLengths);
  base.shrimpVisuals = stringArray(saved.shrimpVisuals);
  // Draf lama hanya punya satu temuan visual: berlaku untuk semua ekor.
  if (!base.shrimpVisuals.length && typeof saved.visualCheck === "string") {
    const count = Math.min(1000, Math.max(0, Math.trunc(Number(base.shrimpCount)) || 0));
    base.shrimpVisuals = Array<string>(count).fill(base.visualCheck);
  }
  return base;
}
