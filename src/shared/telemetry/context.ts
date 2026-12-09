/**
 * Kontrak konteks batch chamber (`GET /api/v1/chambers/{id}/context`). Murni
 * tanpa I/O, dipakai server dan browser.
 */

import type { StorageKind } from "../dataset/freshness-reference.ts";

export interface ChamberContext {
  /** Batch yang terakhir memakai chamber ini; null bila belum pernah ada. */
  batch: { batchId: string; marketSource: string; locked: boolean } | null;
  /** Grup batch itu yang sudah punya tahap; suhu ruang lebih dulu. */
  groups: {
    storageCondition: StorageKind;
    stageNumber: number;
    timepointCode: string;
  }[];
  /** Null berarti tidak ada sesi pengukuran yang sedang berjalan. */
  activeSession: {
    sessionId: string;
    storageCondition: StorageKind;
    startedAtUtc: string;
    endsAtUtc: string;
  } | null;
}
