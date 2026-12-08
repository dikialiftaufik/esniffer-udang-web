import type { Prisma } from "@prisma/client";
import { notFound } from "../../../../server/http/errors.ts";
import { jsonResponse } from "../../../../server/http/response.ts";
import { prisma } from "../../../../server/db/client.ts";
import type { ServiceEnv } from "../../../../server/http/handler.ts";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FRESHNESS_THRESHOLD_SECONDS = 15;

/** Kolom sensor yang dilaporkan beserta nama field Prisma-nya. */
const SENSOR_FIELDS = [
  "temperatureC",
  "humidityPercent",
  "mq137Raw",
  "mq136Raw",
  "mq4Raw",
] as const;
type SensorField = (typeof SENSOR_FIELDS)[number];

interface LastValidPayload {
  value: number;
  measuredAt: string;
  ageSeconds: number;
}

const SENSOR_SELECT = {
  measuredAt: true,
  temperatureC: true,
  humidityPercent: true,
  mq137Raw: true,
  mq136Raw: true,
  mq4Raw: true,
} satisfies Prisma.SensorReadingSelect;

/**
 * Pembacaan valid terakhir untuk satu kolom sensor.
 *
 * Dipakai saat reading terbaru berisi null (sensor error): dashboard tetap bisa
 * menampilkan angka terakhir yang benar-benar terukur, dengan label waktunya.
 * Query hanya dijalankan untuk kolom yang null dan memakai indeks
 * `(device_id, measured_at desc)`, jadi biayanya kecil walau endpoint dipanggil
 * sering.
 */
async function findLastValid(
  chamberId: string,
  deviceId: string,
  field: SensorField,
): Promise<LastValidPayload | null> {
  const where: Prisma.SensorReadingWhereInput = {
    chamberId,
    deviceId,
    measurementTimeQuality: { in: ["SYNCED", "RECONSTRUCTED"] },
    measuredAt: { not: null },
  };
  // Kunci dinamis: tipe Prisma tidak dapat dibentuk dari union nama field.
  (where as Record<string, unknown>)[field] = { not: null };

  const row = await prisma.sensorReading.findFirst({
    where,
    orderBy: [
      { measuredAt: "desc" },
      { receivedAt: "desc" },
      { historySequence: "desc" },
    ],
    select: SENSOR_SELECT,
  });
  if (!row?.measuredAt) return null;
  const raw = row[field];
  if (raw === null || raw === undefined) return null;
  return {
    value: Number(raw),
    measuredAt: row.measuredAt.toISOString(),
    ageSeconds: Math.max(
      0,
      Math.floor((Date.now() - row.measuredAt.getTime()) / 1000),
    ),
  };
}

/** Nilai valid terakhir untuk setiap kolom; null bila kolom masih berisi nilai. */
async function resolveLastValid(
  chamberId: string,
  deviceId: string,
  reading: Record<SensorField, unknown>,
): Promise<Record<SensorField, LastValidPayload | null>> {
  const result = Object.fromEntries(
    SENSOR_FIELDS.map((field) => [field, null]),
  ) as Record<SensorField, LastValidPayload | null>;
  const missing = SENSOR_FIELDS.filter((field) => reading[field] === null);
  const found = await Promise.all(
    missing.map((field) => findLastValid(chamberId, deviceId, field)),
  );
  missing.forEach((field, index) => {
    result[field] = found[index];
  });
  return result;
}

/** Satu sel nilai sensor pada respons /latest. */
function sensorCell(
  value: { toString(): string } | null,
  unit: string,
  quality: string,
  lastValid: LastValidPayload | null,
) {
  return {
    value: value !== null ? Number(value) : null,
    unit,
    quality,
    lastValid,
  };
}

export async function getChamberLatest({ request, context }: ServiceEnv<{ chamberId: string }>): Promise<Response> {
  const { chamberId } = await context.params;

  const url = new URL(request.url);
  const filterDeviceId = url.searchParams.get("deviceId");

  const chamber = await prisma.chamber.findFirst({
    where: UUID_REGEX.test(chamberId)
      ? { id: chamberId }
      : { code: chamberId },
    include: {
      assignments: {
        where: { activeUntil: null },
        include: {
          device: true,
        },
      },
    },
  });

  if (!chamber) {
    throw notFound(`Chamber "${chamberId}" not found`);
  }

  let activeDevices = chamber.assignments.map((a) => a.device);
  if (filterDeviceId) {
    activeDevices = activeDevices.filter(
      (d) => d.id === filterDeviceId || d.mqttDeviceId === filterDeviceId,
    );
  }

  const now = Date.now();
  const deviceStatuses = await Promise.all(
    activeDevices.map(async (device) => {
      // Find latest eligible known-time reading
      const latestReading = await prisma.sensorReading.findFirst({
        where: {
          chamberId: chamber.id,
          deviceId: device.id,
          measurementTimeQuality: { in: ["SYNCED", "RECONSTRUCTED"] },
          measuredAt: { not: null },
        },
        orderBy: [
          { measuredAt: "desc" },
          { receivedAt: "desc" },
          { historySequence: "desc" },
        ],
      });

      // Compute freshness exclusively from measuredAt
      let freshnessState: "fresh" | "stale" | "unknown" = "unknown";
      let ageSeconds: number | null = null;

      if (latestReading && latestReading.measuredAt) {
        ageSeconds = Math.max(
          0,
          Math.floor((now - latestReading.measuredAt.getTime()) / 1000),
        );
        freshnessState =
          ageSeconds <= FRESHNESS_THRESHOLD_SECONDS ? "fresh" : "stale";
      }

      const lastValid = latestReading
        ? await resolveLastValid(chamber.id, device.id, latestReading)
        : null;

      return {
        device: {
          id: device.id,
          mqttDeviceId: device.mqttDeviceId,
          name: device.name,
        },
        connection: {
          state: device.connectionState,
          evidence: device.connectionEvidence,
          bootId: device.currentBootId,
          sessionId: device.currentSessionId,
          lastSeenAt: device.lastSeenAt
            ? device.lastSeenAt.toISOString()
            : null,
          statusProcessedAt: device.lastStatusProcessedAt
            ? device.lastStatusProcessedAt.toISOString()
            : null,
        },
        freshness: {
          state: freshnessState,
          ageSeconds,
          thresholdSeconds: FRESHNESS_THRESHOLD_SECONDS,
        },
        reading: latestReading
          ? {
              id: latestReading.id,
              measuredAt: latestReading.measuredAt
                ? latestReading.measuredAt.toISOString()
                : null,
              receivedAt: latestReading.receivedAt.toISOString(),
              measurementTimeQuality: latestReading.measurementTimeQuality,
              values: {
                temperatureC: sensorCell(
                  latestReading.temperatureC,
                  "°C",
                  latestReading.temperatureQuality,
                  lastValid?.temperatureC ?? null,
                ),
                humidityPercent: sensorCell(
                  latestReading.humidityPercent,
                  "%RH",
                  latestReading.humidityQuality,
                  lastValid?.humidityPercent ?? null,
                ),
                mq137Raw: sensorCell(
                  latestReading.mq137Raw,
                  "raw",
                  latestReading.mq137Quality,
                  lastValid?.mq137Raw ?? null,
                ),
                mq136Raw: sensorCell(
                  latestReading.mq136Raw,
                  "raw",
                  latestReading.mq136Quality,
                  lastValid?.mq136Raw ?? null,
                ),
                mq4Raw: sensorCell(
                  latestReading.mq4Raw,
                  "raw",
                  latestReading.mq4Quality,
                  lastValid?.mq4Raw ?? null,
                ),
              },
            }
          : null,
      };
    }),
  );

  return jsonResponse({
    chamber: {
      id: chamber.id,
      code: chamber.code,
      name: chamber.name,
    },
    devices: deviceStatuses,
  });
}
