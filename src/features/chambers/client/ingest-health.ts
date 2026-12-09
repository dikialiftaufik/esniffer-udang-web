/**
 * Ringkasan kesehatan ingest (`GET /api/v1/ingest/health`) untuk peringatan
 * dashboard. Murni tanpa React; kalimatnya dari kamus (`panel.ingestWarning`).
 */

function outcomesOf(entry: unknown): Record<string, unknown> {
  const outcomes = (entry as { outcomes?: unknown } | null)?.outcomes;
  return typeof outcomes === "object" && outcomes !== null
    ? (outcomes as Record<string, unknown>)
    : {};
}

function listOf(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/**
 * Jumlah pesan yang ditolak karena alat belum dipasangkan ke chamber: hasil
 * `rejected:ASSIGNMENT_NOT_FOUND` per alat dan semua hasil pengirim tak
 * dikenal. Null bila tidak ada (tidak ada peringatan) atau payload rusak.
 */
export function rejectedMessageCount(payload: unknown): number | null {
  const data = (payload as { data?: unknown } | null)?.data as
    | { devices?: unknown; unknownSenders?: unknown }
    | undefined;
  let dropped = 0;
  for (const device of listOf(data?.devices)) {
    const n = outcomesOf(device)["rejected:ASSIGNMENT_NOT_FOUND"];
    if (typeof n === "number" && Number.isFinite(n)) dropped += n;
  }
  for (const sender of listOf(data?.unknownSenders)) {
    for (const n of Object.values(outcomesOf(sender)))
      if (typeof n === "number" && Number.isFinite(n)) dropped += n;
  }
  return dropped > 0 ? dropped : null;
}
