import { validationError } from "../../../server/http/errors.ts";
import { parseDecimalNumber } from "../../../server/http/validation.ts";
import { MAX_SHRIMP_ROWS, summarizeVisual, type ShrimpRow } from "../../../shared/dataset/shrimp.ts";
import { dec, DB_TO_VISUAL, parseVisualCheck } from "./dataset.ts";

type DbRow = {
  shrimpNo: number;
  tempC: { toNumber(): number } | null;
  lengthCm: { toNumber(): number } | null;
  visualCheck: string;
};

/** Satu baris per ekor, bernomor 1..shrimpCount tanpa lompatan atau ganda. */
export function parseShrimpRows(value: unknown, shrimpCount: number): ShrimpRow[] {
  if (!Array.isArray(value) || value.length !== shrimpCount || shrimpCount > MAX_SHRIMP_ROWS) {
    throw validationError(
      `Field "shrimpMeasurements" harus berisi ${shrimpCount} baris (maksimal ${MAX_SHRIMP_ROWS})`,
    );
  }
  const seen = new Set<number>();
  const rows = value.map((item) => {
    const row = (item ?? {}) as Record<string, unknown>;
    const no = row.no as number;
    if (!Number.isInteger(no) || no < 1 || no > shrimpCount || seen.has(no))
      throw validationError('Field "shrimpMeasurements.no" harus unik, 1 sampai jumlah udang');
    seen.add(no);
    const optional = (field: "tempC" | "lengthCm") =>
      row[field] === null || row[field] === undefined
        ? null
        : parseDecimalNumber(row[field], `shrimpMeasurements.${field}`);
    parseVisualCheck(row.visualCheck);
    return {
      no,
      tempC: optional("tempC"),
      lengthCm: optional("lengthCm"),
      visualCheck: row.visualCheck as ShrimpRow["visualCheck"],
    };
  });
  return rows.sort((a, b) => a.no - b.no);
}

export function mean(values: readonly (number | null)[]): number | null {
  const present = values.filter((v): v is number => v !== null);
  if (!present.length) return null;
  return Math.round((present.reduce((a, b) => a + b, 0) / present.length) * 100) / 100;
}

/** Nilai batch yang diturunkan dari baris; yang tidak terukur dibiarkan apa adanya. */
export function derivedFromRows(rows: readonly ShrimpRow[]) {
  const temp = mean(rows.map((r) => r.tempC));
  const length = mean(rows.map((r) => r.lengthCm));
  return {
    fields: {
      ...(temp === null ? {} : { initialTempC: temp }),
      ...(length === null ? {} : { shrimpLengthCm: length }),
    },
    visualCheck: summarizeVisual(rows.map((r) => r.visualCheck)),
  };
}

export function serializeShrimpRows(rows: readonly DbRow[]): ShrimpRow[] {
  return rows.map((r) => ({
    no: r.shrimpNo,
    tempC: dec(r.tempC),
    lengthCm: dec(r.lengthCm),
    visualCheck: DB_TO_VISUAL[r.visualCheck],
  }));
}

export function toShrimpCreate(batchId: string, rows: readonly ShrimpRow[]) {
  return rows.map((r) => ({
    batchId,
    shrimpNo: r.no,
    tempC: r.tempC,
    lengthCm: r.lengthCm,
    visualCheck: parseVisualCheck(r.visualCheck),
  }));
}

/** Suhu per ekor satu tahap: jumlahnya harus sama dengan udang per sesi grup. */
export function parseShrimpTemps(value: unknown, sampleShrimpCount: number): number[] {
  if (!Array.isArray(value) || value.length !== sampleShrimpCount || sampleShrimpCount > MAX_SHRIMP_ROWS)
    throw validationError(`Field "shrimpTemps" harus berisi ${sampleShrimpCount} suhu`);
  return value.map((item) => parseDecimalNumber(item, "shrimpTemps"));
}

export function toSessionRows(sessionId: string, temps: readonly number[]) {
  return temps.map((tempC, i) => ({ sessionId, shrimpNo: i + 1, tempC }));
}
