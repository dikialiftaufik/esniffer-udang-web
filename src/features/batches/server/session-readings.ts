import { baselineCutoffUtc } from "../../../shared/dataset/dataset.ts";
import type { Prisma } from "@prisma/client";

/**
 * Reading milik satu sesi, untuk grafik dan CSV sesi: yang sudah tertaut, plus
 * yang belum tertaut ke sesi/batch mana pun dari chamber yang sama (dan alat
 * yang sama bila sesi mencatatnya) di rentang [mulai, selesai) — setengah
 * terbuka seperti `backfillSessionReadings`. Sesi lama tanpa alat tetap melihat
 * data chamber-nya. Tanpa waktu selesai atau chamber, hanya yang tertaut.
 */
export function sessionReadingsWhere(s: {
  id: string;
  chamberId: string | null;
  deviceId: string | null;
  startedAtUtc: Date;
  endedAtUtc: Date | null;
}): Prisma.SensorReadingWhereInput {
  const linked: Prisma.SensorReadingWhereInput = { sessionId: s.id };
  if (!s.chamberId || !s.endedAtUtc) return linked;
  return {
    OR: [
      linked,
      {
        sessionId: null,
        batchId: null,
        chamberId: s.chamberId,
        ...(s.deviceId ? { deviceId: s.deviceId } : {}),
        measuredAt: { gte: s.startedAtUtc, lt: s.endedAtUtc },
      },
    ],
  };
}

/**
 * Fase baseline sebuah reading. Reading yang belum tertaut belum ditandai, jadi
 * fasenya ditentukan dari waktunya; grafik dan CSV memakai aturan yang sama.
 */
export function inBaseline(isBaseline: boolean | null, at: Date, startedAtUtc: Date): boolean {
  return isBaseline ?? at.getTime() < baselineCutoffUtc(startedAtUtc).getTime();
}
