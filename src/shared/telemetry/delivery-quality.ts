/**
 * Kualitas pengiriman data per tahap pengujian dan per kelompok.
 *
 * Masukan adalah pembacaan yang SUDAH tertaut ke tahap. Nilai yang tidak bisa
 * dihitung = null (tampil sebagai "—"), bukan 0.
 *
 * Batasan yang tidak bisa terlihat dari data:
 * - Firmware tidak menyimpan data saat terputus dan tidak menaikkan `sequence`,
 *   sehingga kehilangan selama terputus tidak muncul di angka pengiriman.
 * - Kehilangan di awal/akhir tahap dan di antara dua boot juga tidak terdeteksi.
 * - `backfill` berjalan saat tahap diselesaikan, jadi pembacaan yang tiba
 *   sesudahnya tidak tertaut dan tidak ikut dihitung.
 */

export const TARGET_INTERVAL_MS = 500;
export const BATAS_LATENCY_MS = 1000; // pilihan proyek, bukan standar

export interface QualityReading {
  deviceId: string;
  bootId: string;
  sequence: bigint;
  sampleUptimeMs: bigint | null;
  measuredAt: Date;
  receivedAt: Date;
  timeQuality: "SYNCED" | "RECONSTRUCTED";
}

export interface QualityStage {
  timepointCode: string;
  startedAtUtc: Date;
  endedAtUtc: Date;
  readings: readonly QualityReading[];
}

export interface DeliveryQuality {
  stored: number;
  expected: number;
  completenessPct: number | null;
  sent: number;
  missing: number | null;
  deliveryPct: number | null;
  medianLatencyMs: number | null;
  latencyWithinPct: number | null;
  medianIntervalMs: number | null;
  maxGapMs: number | null;
  maxGapCode: string | null;
  stageCount: number;
  stagesWithGaps: string[];
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Buang duplikat `(deviceId, bootId, sequence)`, lalu urutkan menurut waktu. */
function uniqueByTime(readings: readonly QualityReading[]): QualityReading[] {
  const seen = new Map<string, QualityReading>();
  for (const r of readings) {
    const key = `${r.deviceId}|${r.bootId}|${r.sequence}`;
    if (!seen.has(key)) seen.set(key, r);
  }
  return [...seen.values()].sort(
    (a, b) => a.measuredAt.getTime() - b.measuredAt.getTime() || Number(a.sequence - b.sequence),
  );
}

/** Satu tahap = `[stage]`. Pembilang dan penyebut digabung, bukan rata-rata persentase. */
export function deliveryQuality(stages: readonly QualityStage[]): DeliveryQuality {
  let stored = 0;
  let expected = 0;
  let sent = 0;
  let maxGapMs: number | null = null;
  let maxGapCode: string | null = null;
  const latencies: number[] = [];
  const intervals: number[] = [];
  const stagesWithGaps: string[] = [];

  for (const stage of stages) {
    const readings = uniqueByTime(stage.readings);
    stored += readings.length;
    expected += Math.round(
      (stage.endedAtUtc.getTime() - stage.startedAtUtc.getTime()) / TARGET_INTERVAL_MS,
    );

    // Rentang sequence per boot, dihitung di dalam tahap ini saja: satu boot
    // yang melintasi beberapa tahap tidak menganggap jeda antar-tahap hilang.
    const boots = new Map<string, { min: bigint; max: bigint }>();
    let hasGap = false;
    let previous: QualityReading | null = null;
    for (const r of readings) {
      // Latency hanya sah untuk jam alat yang tersinkron.
      if (r.timeQuality === "SYNCED")
        latencies.push(r.receivedAt.getTime() - r.measuredAt.getTime());

      const key = `${r.deviceId}|${r.bootId}`;
      const range = boots.get(key);
      if (!range) boots.set(key, { min: r.sequence, max: r.sequence });
      else {
        if (r.sequence < range.min) range.min = r.sequence;
        if (r.sequence > range.max) range.max = r.sequence;
      }

      // Interval pengiriman (bukan sampling ADC): uptime alat bila satu boot.
      if (previous) {
        const interval =
          previous.bootId === r.bootId &&
          previous.sampleUptimeMs !== null &&
          r.sampleUptimeMs !== null
            ? Number(r.sampleUptimeMs - previous.sampleUptimeMs)
            : r.measuredAt.getTime() - previous.measuredAt.getTime();
        intervals.push(interval);
        if (maxGapMs === null || interval > maxGapMs) {
          maxGapMs = interval;
          maxGapCode = stage.timepointCode;
        }
        if (interval > 2 * TARGET_INTERVAL_MS) hasGap = true;
      }
      previous = r;
    }
    for (const { min, max } of boots.values()) sent += Number(max - min) + 1;
    if (hasGap) stagesWithGaps.push(stage.timepointCode);
  }

  // Nilai negatif tidak dipotong; median negatif berarti jam tidak bisa dipercaya.
  const rawLatency = median(latencies);
  const medianLatencyMs = rawLatency !== null && rawLatency >= 0 ? rawLatency : null;

  return {
    stored,
    expected,
    completenessPct: expected > 0 ? Math.min((stored / expected) * 100, 100) : null,
    sent,
    missing: sent > 0 ? sent - stored : null,
    deliveryPct: sent > 0 ? (stored / sent) * 100 : null,
    medianLatencyMs,
    latencyWithinPct:
      medianLatencyMs === null
        ? null
        : (latencies.filter((l) => l <= BATAS_LATENCY_MS).length / latencies.length) * 100,
    medianIntervalMs: median(intervals),
    maxGapMs,
    maxGapCode,
    stageCount: stages.length,
    stagesWithGaps,
  };
}
