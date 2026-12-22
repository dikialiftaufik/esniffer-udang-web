import { validationError } from "../../../server/http/errors.ts";
import {
  parseDecimalNumber,
  parseIntMinimum,
  parseIsoDate,
  parseOptionalString,
  parsePositiveNumber,
  parseRequiredString,
} from "../../../server/http/validation.ts";
import type {
  ApiColdStorageMode,
  ApiInitialCondition,
  ApiSessionStatus,
  ApiSourceType,
  ApiVisualCheck,
} from "../../../shared/dataset/dataset-api.ts";
import {
  isColdChainCompliant,
  isFutureTime,
  isProcurementWindow,
  MAX_PHOTO_CAPTION_LENGTH,
  MIN_BATCH_SHRIMP,
  transportDurationMs,
  type StorageConditionCode,
} from "../../../shared/dataset/dataset.ts";
import { isShrimpType } from "../../../shared/dataset/shrimp.ts";

// Revisi putaran 2 butir 6: supermarket menjadi nilai enum source_type.
const SOURCE_TO_DB = {
  market: "MARKET",
  farm: "FARM",
  supermarket: "SUPERMARKET",
} as const;
export const DB_TO_SOURCE: Record<string, ApiSourceType> = {
  MARKET: "market",
  FARM: "farm",
  SUPERMARKET: "supermarket",
};

const CONDITION_TO_DB = { dead: "DEAD", alive: "ALIVE" } as const;
// Peta DB → API diekspor agar konsumen lain (mis. ekspor CSV) tidak menyalin
// peta lowercase sendiri dan istilah tetap satu sumber kebenaran.
export const DB_TO_CONDITION: Record<string, ApiInitialCondition> = {
  DEAD: "dead",
  ALIVE: "alive",
};

const VISUAL_TO_DB = {
  normal: "NORMAL",
  melanosis: "MELANOSIS",
  damaged: "DAMAGED",
  mixed_species: "MIXED_SPECIES",
} as const;
export const DB_TO_VISUAL: Record<string, ApiVisualCheck> = {
  NORMAL: "normal",
  MELANOSIS: "melanosis",
  DAMAGED: "damaged",
  MIXED_SPECIES: "mixed_species",
};

const STORAGE_TO_DB = { room_temp: "ROOM_TEMP", cold: "COLD" } as const;
export const DB_TO_STORAGE: Record<string, StorageConditionCode> = {
  ROOM_TEMP: "room_temp",
  COLD: "cold",
};

export function parseSourceType(
  val: unknown,
): "MARKET" | "FARM" | "SUPERMARKET" {
  const normalized =
    val === undefined || val === null || val === "" ? "market" : val;
  if (
    normalized === "market" ||
    normalized === "farm" ||
    normalized === "supermarket"
  ) {
    return SOURCE_TO_DB[normalized];
  }
  throw validationError(
    'Field "sourceType" harus "market", "farm", atau "supermarket"',
  );
}

export function parseInitialCondition(val: unknown): "DEAD" | "ALIVE" {
  if (val === "dead" || val === "alive") {
    return CONDITION_TO_DB[val];
  }
  throw validationError('Field "initialCondition" harus dead atau alive');
}

export function parseVisualCheck(
  val: unknown,
): "NORMAL" | "MELANOSIS" | "DAMAGED" | "MIXED_SPECIES" {
  if (
    val === "normal" ||
    val === "melanosis" ||
    val === "damaged" ||
    val === "mixed_species"
  ) {
    return VISUAL_TO_DB[val];
  }
  throw validationError(
    'Field "visualCheck" harus normal, melanosis, damaged, atau mixed_species',
  );
}

const COLD_MODE_TO_DB = {
  chamber: "CHAMBER",
  plain_fridge: "PLAIN_FRIDGE",
} as const;
const DB_TO_COLD_MODE: Record<string, ApiColdStorageMode> = {
  CHAMBER: "chamber",
  PLAIN_FRIDGE: "plain_fridge",
};

export function parseColdStorageMode(val: unknown): "CHAMBER" | "PLAIN_FRIDGE" {
  if (val === "chamber" || val === "plain_fridge") {
    return COLD_MODE_TO_DB[val];
  }
  throw validationError(
    'Field "coldStorageMode" harus chamber atau plain_fridge',
  );
}

export function parseStorageCondition(val: unknown): {
  api: StorageConditionCode;
  db: "ROOM_TEMP" | "COLD";
} {
  if (val === "room_temp" || val === "cold") {
    return { api: val, db: STORAGE_TO_DB[val] };
  }
  throw validationError('Field "storageCondition" harus room_temp atau cold');
}

/** Caption foto: wajib terisi (maks 140 karakter) agar tiap foto bisa dibedakan. */
export function parsePhotoCaption(val: unknown, index: number): string {
  const caption = typeof val === "string" ? val.trim() : "";
  if (caption === "") {
    throw validationError(
      `Caption foto ke-${index + 1} wajib diisi (maks ${MAX_PHOTO_CAPTION_LENGTH} karakter)`,
    );
  }
  if (caption.length > MAX_PHOTO_CAPTION_LENGTH) {
    throw validationError(
      `Caption foto ke-${index + 1} maksimal ${MAX_PHOTO_CAPTION_LENGTH} karakter`,
    );
  }
  return caption;
}

/** Decimal Prisma → number JSON; null lolos apa adanya. */
export function dec(
  val: { toNumber(): number } | null | undefined,
): number | null {
  if (val === null || val === undefined) return null;
  return val.toNumber();
}

const iso = (d: Date | null | undefined): string | null =>
  d ? d.toISOString() : null;

type DbBatch = {
  departureLocation?: string | null;
  buyerName?: string | null;
  buyerEmail?: string | null;
  id: string;
  batchId: string;
  departedAtUtc: Date | null;
  procuredAtUtc: Date;
  marketSource: string;
  sourceType: string;
  shrimpType: string | null;
  shrimpCount: number;
  sizeGrade: number;
  shrimpLengthCm: { toNumber(): number } | null;
  totalWeightG: { toNumber(): number };
  initialCondition: string;
  initialTempC: { toNumber(): number };
  arrivedAtUtc: Date;
  coolerTempDepartureC: { toNumber(): number } | null;
  coolerTempMarketC: { toNumber(): number };
  coolerTempLabC: { toNumber(): number };
  iceToShrimpRatio: string;
  rejectionNotes: string | null;
  lockedAt: Date | null;
  createdAt: Date;
  /** Label operator perangkat pencatat (akun dipakai bersama). */
  operatorLabel?: string | null;
};

export function serializeBatch(b: DbBatch, options?: { includeEmail?: boolean }) {
  return {
    departureLocation: b.departureLocation ?? null,
    buyerName: b.buyerName ?? null,
    // Data pribadi: hanya untuk ADMIN.
    buyerEmail: options?.includeEmail === true ? (b.buyerEmail ?? null) : null,
    id: b.id,
    batchId: b.batchId,
    departedAtUtc: iso(b.departedAtUtc),
    procuredAtUtc: b.procuredAtUtc.toISOString(),
    marketSource: b.marketSource,
    shrimpType: b.shrimpType?.toLowerCase() ?? null,
    sourceType: DB_TO_SOURCE[b.sourceType] ?? b.sourceType,
    shrimpCount: b.shrimpCount,
    sizeGrade: b.sizeGrade,
    shrimpLengthCm: dec(b.shrimpLengthCm),
    totalWeightG: dec(b.totalWeightG),
    initialCondition: DB_TO_CONDITION[b.initialCondition] ?? b.initialCondition,
    initialTempC: dec(b.initialTempC),
    arrivedAtUtc: b.arrivedAtUtc.toISOString(),
    coolerTempDepartureC: dec(b.coolerTempDepartureC),
    coolerTempMarketC: dec(b.coolerTempMarketC),
    coolerTempLabC: dec(b.coolerTempLabC),
    // Alias deprecated (butir 7): konsumen JSON lama masih membaca nama
    // min/max. Nilai sama persis dengan market/lab; hapus setelah kontrak
    // lama benar-benar tidak dipakai.
    coolerTempMinC: dec(b.coolerTempMarketC),
    coolerTempMaxC: dec(b.coolerTempLabC),
    iceToShrimpRatio: b.iceToShrimpRatio,
    rejectionNotes: b.rejectionNotes,
    // Nama operator yang mencatat; null pada baris lama sebelum Fase 0.
    operatorLabel: b.operatorLabel ?? null,
    lockedAt: iso(b.lockedAt),
    createdAt: b.createdAt.toISOString(),
  };
}

type DbGroup = {
  id: string;
  groupId: string;
  batchId: string;
  chamberId: string | null;
  storageCondition: string;
  coldStorageMode: string;
  targetTempC: { toNumber(): number };
  labTempC: { toNumber(): number } | null;
  visualCheck: string;
  labWeightBeforeG: { toNumber(): number } | null;
  labWeightAfterG: { toNumber(): number } | null;
  sampleShrimpCount: number;
  createdAt: Date;
  endedAtUtc: Date | null;
};

export function serializeGroup(g: DbGroup) {
  return {
    id: g.id,
    groupId: g.groupId,
    batchId: g.batchId,
    chamberId: g.chamberId,
    storageCondition: DB_TO_STORAGE[g.storageCondition] ?? g.storageCondition,
    coldStorageMode: DB_TO_COLD_MODE[g.coldStorageMode] ?? g.coldStorageMode,
    targetTempC: dec(g.targetTempC),
    labTempC: dec(g.labTempC),
    visualCheck: DB_TO_VISUAL[g.visualCheck] ?? g.visualCheck,
    labWeightBeforeG: dec(g.labWeightBeforeG),
    labWeightAfterG: dec(g.labWeightAfterG),
    sampleShrimpCount: g.sampleShrimpCount,
    createdAt: g.createdAt.toISOString(),
    endedAtUtc: g.endedAtUtc?.toISOString() ?? null,
  };
}

export function toApiSessionStatus(db: string): ApiSessionStatus {
  const lowered = db.toLowerCase();
  if (
    lowered === "open" ||
    lowered === "complete" ||
    lowered === "incomplete" ||
    lowered === "locked"
  ) {
    return lowered;
  }
  throw validationError(`Status sesi tidak dikenal: ${db}`);
}

type DbSession = {
  id: string;
  sessionId: string;
  groupId: string;
  batchId: string;
  chamberId: string | null;
  deviceId: string | null;
  timepointCode: string;
  elapsedHours: number;
  startedAtUtc: Date;
  endedAtUtc: Date | null;
  durationSeconds: number | null;
  baselineMq137: { toNumber(): number } | null;
  baselineMq136: { toNumber(): number } | null;
  baselineMq4: { toNumber(): number } | null;
  warmupDone: boolean;
  cleaningDone: boolean;
  shrimpTempC: { toNumber(): number } | null;
  shrimpWeightG: { toNumber(): number } | null;
  status: string;
  lockedAt: Date | null;
  createdAt: Date;
  /** Jejak kalibrasi & operator (Fase 0); null pada baris sebelum migrasi. */
  calibrationCompletedAtUtc?: Date | null;
  calibrationVersion?: number | null;
  createdByOperator?: string | null;
  createdByDevice?: string | null;
  completedByOperator?: string | null;
  completedByDevice?: string | null;
};

export function serializeSession(s: DbSession) {
  return {
    id: s.id,
    sessionId: s.sessionId,
    groupId: s.groupId,
    batchId: s.batchId,
    chamberId: s.chamberId,
    deviceId: s.deviceId,
    timepointCode: s.timepointCode,
    elapsedHours: s.elapsedHours,
    startedAtUtc: s.startedAtUtc.toISOString(),
    endedAtUtc: iso(s.endedAtUtc),
    durationSeconds: s.durationSeconds ?? null,
    // Data observasi per tahap (migrasi 20261022170000): baris lama = null.
    shrimpTempC: dec(s.shrimpTempC),
    shrimpWeightG: dec(s.shrimpWeightG),
    baselineMq137: dec(s.baselineMq137),
    baselineMq136: dec(s.baselineMq136),
    baselineMq4: dec(s.baselineMq4),
    warmupDone: s.warmupDone,
    cleaningDone: s.cleaningDone,
    // Bukti prasyarat kalibrasi + siapa yang mencatat/menyelesaikan tahap.
    calibrationCompletedAtUtc: iso(s.calibrationCompletedAtUtc ?? null),
    calibrationVersion: s.calibrationVersion ?? null,
    createdByOperator: s.createdByOperator ?? null,
    createdByDevice: s.createdByDevice ?? null,
    completedByOperator: s.completedByOperator ?? null,
    completedByDevice: s.completedByDevice ?? null,
    status: toApiSessionStatus(s.status),
    lockedAt: iso(s.lockedAt),
    createdAt: s.createdAt.toISOString(),
  };
}

/**
 * GATE B: urutan waktu berangkat → beli → tiba di lab. Durasi perjalanan
 * dihitung tiba dikurangi berangkat; >3 jam butuh pengakuan deviasi eksplisit.
 * `departedAtUtc` null hanya pada baris lama: durasinya tidak bisa dihitung.
 */
export function assertTransportGates(
  departedAtUtc: Date | null,
  procuredAtUtc: Date,
  arrivedAtUtc: Date,
  deviationAcknowledged: unknown,
): void {
  // `<= 0` (bukan `< 0`) karena cek DB menuntut urutan ketat, jadi waktu yang
  // sama persis pun harus ditolak di lapisan aplikasi.
  if (departedAtUtc && transportDurationMs(departedAtUtc, procuredAtUtc) <= 0) {
    throw validationError(
      "Tanggal dan jam berangkat harus sebelum tanggal dan jam beli",
    );
  }
  if (transportDurationMs(procuredAtUtc, arrivedAtUtc) <= 0) {
    throw validationError(
      "Tanggal dan jam tiba harus setelah tanggal dan jam beli",
    );
  }
  if (
    departedAtUtc &&
    !isColdChainCompliant(departedAtUtc, arrivedAtUtc) &&
    deviationAcknowledged !== true
  ) {
    throw validationError(
      "Durasi transportasi melebihi 3 jam; ulangi dengan deviationAcknowledged=true untuk mencatat sebagai deviasi",
    );
  }
}

/** GATE A: jendela pengadaan 05:00–12:00 WIB untuk berangkat, beli, dan tiba. */
export function assertProcurementWindow(label: string, atUtc: Date): void {
  if (!isProcurementWindow(atUtc)) {
    throw validationError(
      `Field "${label}" harus di antara 05:00–12:00 WIB sesuai protokol`,
    );
  }
}

/**
 * Parsing & validasi lengkap payload data batch (data pencatatan langkah 1–2
 * wizard). POST create dan PATCH update di route /batches memakai fungsi ini
 * atas dasar satu sumber kebenaran, jadi aturan gerbang tidak bisa berbeda
 * antara "buat baru" dan "koreksi data".
 *
 * `stored` diisi saat koreksi: field yang memang kosong pada baris lama boleh
 * tetap kosong, dan gerbang waktu hanya berlaku bila salah satu waktu berubah.
 *
 * `body` boleh berisi field di luar daftar ini (id, sizeGrade, aliash lama
 * coolerTempMinC/MaxC, dsb.) — dibaca hanya field yang relevan; sizeGrade
 * selalu dihitung ulang dari jumlah ÷ berat agar kontra uyar selalu serasi.
 */
export function parseBatchFields(
  body: Record<string, unknown> | undefined,
  requireShrimpType = true,
  stored?: {
    departedAtUtc: Date | null;
    procuredAtUtc: Date;
    arrivedAtUtc: Date;
    coolerTempDepartureC: unknown;
    shrimpLengthCm: unknown;
    shrimpCount: number;
  },
): {
  departedAtUtc: Date | null;
  procuredAtUtc: Date;
  arrivedAtUtc: Date;
  marketSource: string;
  sourceType: "MARKET" | "FARM" | "SUPERMARKET";
  shrimpType: "VANAME" | "WINDU" | null;
  shrimpCount: number;
  sizeGrade: number;
  shrimpLengthCm: number | null;
  totalWeightG: number;
  initialCondition: "DEAD" | "ALIVE";
  initialTempC: number;
  coolerTempDepartureC: number | null;
  coolerTempMarketC: number;
  coolerTempLabC: number;
  iceToShrimpRatio: string;
  rejectionNotes: string | null;
} {
  const b = body ?? {};
  // Helper menerima body JSON apa pun; field tanggal dibaca sebagai string.
  const asStr = (v: unknown): string | null =>
    typeof v === "string" ? v : null;
  const keepsNull = (value: unknown, old: unknown) =>
    stored !== undefined && old === null && (value === undefined || value === null);
  const departedAtUtc = keepsNull(b.departedAtUtc, stored?.departedAtUtc)
    ? null
    : parseIsoDate(asStr(b?.departedAtUtc), "departedAtUtc", true)!;
  const procuredAtUtc = parseIsoDate(
    asStr(b?.procuredAtUtc),
    "procuredAtUtc",
    true,
  )!;
  const marketSource = parseRequiredString(
    b?.marketSource,
    "marketSource",
    1,
    100,
  );
  const sourceType = parseSourceType(b?.sourceType);
  const shrimpType =
    b.shrimpType == null && !requireShrimpType
      ? null
      : parseShrimpType(b.shrimpType);
  // Jumlah udang tidak lagi dibatasi 10–100: bilangan bulat ≥ 1, batas atas
  // hanya lebar kolom INTEGER.
  const shrimpCount = parseIntMinimum(b?.shrimpCount, "shrimpCount", 1);
  if (shrimpCount < MIN_BATCH_SHRIMP && shrimpCount !== stored?.shrimpCount)
    throw validationError(
      `Field "shrimpCount" minimal ${MIN_BATCH_SHRIMP} ekor: satu untuk suhu ruang, satu untuk suhu dingin`,
    );
  // Ukuran ekor/kg terhitung otomatis (tidak dibaca dari input):
  // jumlah ekor ÷ berat total (gram) × 1000, dibulatkan ke bilangan bulat.
  const totalWeightG = parsePositiveNumber(
    b?.totalWeightG,
    "totalWeightG",
    2000,
  );
  const derivedSizeGrade = Math.round((shrimpCount / totalWeightG) * 1000);
  if (derivedSizeGrade > 2147483647) {
    // Jumlah ekor boleh besar, tetapi kolom size_grade tetap INTEGER: tolak
    // dengan pesan yang menyebut penyebabnya, bukan galat sizeGrade yang ambigu.
    throw validationError(
      'Field "shrimpCount" terlalu besar dibanding "totalWeightG" (sizeGrade melebihi batas penyimpanan)',
    );
  }
  const sizeGrade = parseIntMinimum(derivedSizeGrade, "sizeGrade", 1);
  // Panjang & suhu udang bebas rentang (desimal diterima); yang dijaga hanya
  // kapasitas kolom DECIMAL(5,2) dan presisi 2 desimal.
  const shrimpLengthCm = keepsNull(b.shrimpLengthCm, stored?.shrimpLengthCm)
    ? null
    : parseDecimalNumber(b?.shrimpLengthCm, "shrimpLengthCm");
  if (shrimpLengthCm !== null && shrimpLengthCm <= 0 && shrimpLengthCm !== dec(stored?.shrimpLengthCm as never))
    throw validationError('Field "shrimpLengthCm" harus lebih dari 0');
  const initialCondition = parseInitialCondition(b?.initialCondition);
  const initialTempC = parseDecimalNumber(b?.initialTempC, "initialTempC");
  const arrivedAtUtc = parseIsoDate(
    asStr(b?.arrivedAtUtc),
    "arrivedAtUtc",
    true,
  )!;
  // Tiga titik pengukuran cool box (berangkat, pasar, lab) bebas rentang:
  // penyimpangan dari acuan 0–4 °C hanya peringatan di UI, data tetap disimpan.
  // Nama lama (min/max) tetap diterima sebagai alias deprecated.
  const coolerTempDepartureC = keepsNull(b.coolerTempDepartureC, stored?.coolerTempDepartureC)
    ? null
    : parseDecimalNumber(b?.coolerTempDepartureC, "coolerTempDepartureC");
  const coolerTempMarketC = parseDecimalNumber(
    b?.coolerTempMarketC ?? b?.coolerTempMinC,
    "coolerTempMarketC",
  );
  const coolerTempLabC = parseDecimalNumber(
    b?.coolerTempLabC ?? b?.coolerTempMaxC,
    "coolerTempLabC",
  );
  const iceToShrimpRatio =
    b?.iceToShrimpRatio === undefined || b?.iceToShrimpRatio === ""
      ? "2:1"
      : parseRequiredString(b?.iceToShrimpRatio, "iceToShrimpRatio", 3, 8);
  if (!/^\d+:\d+$/.test(iceToShrimpRatio)) {
    throw validationError(
      'Field "iceToShrimpRatio" harus berpola N:N, contoh 2:1',
    );
  }
  const rejectionNotes = parseOptionalString(
    b?.rejectionNotes,
    "rejectionNotes",
    500,
  );

  const times = [
    ["departedAtUtc", departedAtUtc, stored?.departedAtUtc],
    ["procuredAtUtc", procuredAtUtc, stored?.procuredAtUtc],
    ["arrivedAtUtc", arrivedAtUtc, stored?.arrivedAtUtc],
  ] as const;
  const changed = times.filter(([, at, old]) => !stored || at?.getTime() !== old?.getTime());
  if (changed.length) {
    for (const [label, at] of changed) {
      if (!at) continue;
      assertProcurementWindow(label, at);
      if (isFutureTime(at)) throw validationError(`Field "${label}" tidak boleh di masa depan`);
    }
    assertTransportGates(departedAtUtc, procuredAtUtc, arrivedAtUtc, b?.deviationAcknowledged);
  }

  return {
    departedAtUtc,
    procuredAtUtc,
    arrivedAtUtc,
    marketSource,
    sourceType,
    shrimpType,
    shrimpCount,
    sizeGrade,
    shrimpLengthCm,
    totalWeightG,
    initialCondition,
    initialTempC,
    coolerTempDepartureC,
    coolerTempMarketC,
    coolerTempLabC,
    iceToShrimpRatio,
    rejectionNotes,
  };
}

export function parseShrimpType(value: unknown): "VANAME" | "WINDU" {
  if (!isShrimpType(value))
    throw validationError('Field "shrimpType" wajib vaname atau windu');
  return value === "vaname" ? "VANAME" : "WINDU";
}
