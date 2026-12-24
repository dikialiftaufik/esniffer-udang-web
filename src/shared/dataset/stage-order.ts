import { compareTimepoints } from "./dataset.ts";

/**
 * Alasan waktu mulai sebuah tahap mustahil: sebelum udang dibeli, atau tidak
 * searah dengan urutan timepoint kelompoknya. Dipakai form dan server supaya
 * aturan dan pesannya sama. `null` bila tidak ada masalah.
 */
export function stageStartProblem(
  startedAtUtc: Date,
  timepointCode: string,
  procuredAtUtc: Date | string | null | undefined,
  others: readonly { timepointCode: string; startedAtUtc?: Date | string | null }[],
): string | null {
  const start = startedAtUtc.getTime();
  if (procuredAtUtc && start < new Date(procuredAtUtc).getTime())
    return "Waktu mulai tahap tidak boleh sebelum udang dibeli.";
  for (const other of others) {
    if (!other.startedAtUtc) continue;
    const order = compareTimepoints(other.timepointCode, timepointCode);
    const at = new Date(other.startedAtUtc).getTime();
    if (order === -1 && start <= at)
      return `Waktu mulai tahap harus setelah tahap ${other.timepointCode} dimulai.`;
    if (order === 1 && start >= at)
      return `Waktu mulai tahap harus sebelum tahap ${other.timepointCode} dimulai.`;
  }
  return null;
}

/** Koreksi jam pembelian yang melewati tahap yang sudah tercatat. */
export const purchaseAfterStage = (timepointCode: string): string =>
  `Jam pembelian tidak boleh setelah tahap ${timepointCode} dimulai.`;
