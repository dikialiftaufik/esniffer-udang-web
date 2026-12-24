import type { MeasurementTimeQuality } from "@prisma/client";
import { notFound } from "../../../../server/http/errors.ts";
import { jsonResponse } from "../../../../server/http/response.ts";
import { prisma } from "../../../../server/db/client.ts";
import type { ServiceEnv } from "../../../../server/http/handler.ts";
import {
  deliveryQuality,
  type QualityReading,
  type QualityStage,
} from "../../../../shared/telemetry/delivery-quality.ts";

interface StageSession {
  id: string;
  timepointCode: string;
  status: string;
  chamberId: string | null;
  deviceId: string | null;
  startedAtUtc: Date;
  endedAtUtc: Date | null;
}

interface StageReading {
  sessionId: string | null;
  chamberId: string | null;
  deviceId: string;
  bootId: string;
  sequence: bigint;
  sampleUptimeMs: bigint | null;
  measuredAt: Date | null;
  receivedAt: Date;
  measurementTimeQuality: MeasurementTimeQuality;
}

/**
 * Himpunan kualitas satu tahap: hanya reading yang tertaut, dari chamber dan alat
 * tahap, berwaktu sah, di rentang [mulai, selesai) seperti `backfill.ts`.
 * Lebih sempit daripada `sessionReadingsWhere` (grafik). Null bila tahap belum
 * selesai atau tanpa chamber/alat.
 */
export function qualityStage(
  session: StageSession,
  rows: readonly StageReading[],
): QualityStage | null {
  const { id, chamberId, deviceId, startedAtUtc, endedAtUtc } = session;
  if (session.status === "OPEN" || !endedAtUtc || !chamberId || !deviceId) return null;

  const readings: QualityReading[] = [];
  for (const r of rows) {
    if (
      r.sessionId !== id ||
      r.chamberId !== chamberId ||
      r.deviceId !== deviceId ||
      r.measurementTimeQuality === "UNKNOWN" ||
      !r.measuredAt ||
      r.measuredAt < startedAtUtc ||
      r.measuredAt >= endedAtUtc
    )
      continue;
    readings.push({
      deviceId: r.deviceId,
      bootId: r.bootId,
      sequence: r.sequence,
      sampleUptimeMs: r.sampleUptimeMs,
      measuredAt: r.measuredAt,
      receivedAt: r.receivedAt,
      timeQuality: r.measurementTimeQuality,
    });
  }
  return { timepointCode: session.timepointCode, startedAtUtc, endedAtUtc, readings };
}

export async function getGroupQuality({ context }: ServiceEnv<{ groupId: string }>): Promise<Response> {
  const { groupId } = await context.params;

  const group = await prisma.sampleGroup.findUnique({
    where: { groupId },
    select: { groupId: true },
  });
  if (!group) throw notFound(`Group "${groupId}" not found`);

  const sessions = await prisma.measurementSession.findMany({
    where: {
      groupId,
      status: { not: "OPEN" },
      endedAtUtc: { not: null },
      deviceId: { not: null },
    },
    orderBy: { startedAtUtc: "asc" },
  });
  const rows = await prisma.sensorReading.findMany({
    where: {
      sessionId: { in: sessions.map((s) => s.id) },
      measurementTimeQuality: { in: ["SYNCED", "RECONSTRUCTED"] },
    },
    select: {
      sessionId: true,
      chamberId: true,
      deviceId: true,
      bootId: true,
      sequence: true,
      sampleUptimeMs: true,
      measuredAt: true,
      receivedAt: true,
      measurementTimeQuality: true,
    },
  });

  const bySession = new Map<string | null, typeof rows>();
  for (const row of rows) {
    const list = bySession.get(row.sessionId);
    if (list) list.push(row);
    else bySession.set(row.sessionId, [row]);
  }

  const stages = sessions.flatMap((s) => qualityStage(s, bySession.get(s.id) ?? []) ?? []);
  return jsonResponse(deliveryQuality(stages));
}
