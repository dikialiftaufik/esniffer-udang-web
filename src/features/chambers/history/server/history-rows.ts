/**
 * Pemilihan dan bentuk baris riwayat, dipakai bersama mode kursor, mode
 * halaman, dan ekspor CSV agar ketiganya selalu mencakup baris yang sama.
 */

import { Prisma } from "@prisma/client";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Pembacaan satu chamber pada `[from, to]` yang waktunya diketahui.
 * `historySequence` membatasi sisi snapshot: `lte` untuk isi tabel dan
 * unduhan, `gt` untuk menghitung baris yang lebih baru. `deviceId` boleh UUID
 * atau ID MQTT; ID yang tidak dikenal menghasilkan nol baris.
 */
export function historyWhere(
  chamberId: string,
  from: Date,
  to: Date,
  deviceId: string | undefined,
  historySequence: Prisma.BigIntNullableFilter<"SensorReading">,
): Prisma.SensorReadingWhereInput {
  const where: Prisma.SensorReadingWhereInput = {
    chamberId,
    measurementTimeQuality: { in: ["SYNCED", "RECONSTRUCTED"] },
    measuredAt: { gte: from, lte: to },
    historySequence,
  };

  if (deviceId) {
    if (UUID_REGEX.test(deviceId)) {
      where.deviceId = deviceId;
    } else {
      where.device = { mqttDeviceId: deviceId };
    }
  }
  return where;
}

export const HISTORY_INCLUDE = {
  device: { select: { id: true, mqttDeviceId: true, name: true } },
} satisfies Prisma.SensorReadingInclude;

type HistoryReading = Prisma.SensorReadingGetPayload<{
  include: typeof HISTORY_INCLUDE;
}>;

/** Satu entri `data` pada respons riwayat. */
export function toHistoryItem(r: HistoryReading) {
  return {
    id: r.id,
    deviceId: r.deviceId,
    chamberId: r.chamberId,
    messageId: r.messageId,
    payloadSha256: r.payloadSha256,
    measuredAt: r.measuredAt ? r.measuredAt.toISOString() : null,
    receivedAt: r.receivedAt.toISOString(),
    measurementTimeQuality: r.measurementTimeQuality,
    historySequence: r.historySequence ? r.historySequence.toString() : null,
    device: r.device,
    values: {
      temperatureC: {
        value: r.temperatureC !== null ? Number(r.temperatureC) : null,
        unit: "°C",
        quality: r.temperatureQuality,
      },
      humidityPercent: {
        value: r.humidityPercent !== null ? Number(r.humidityPercent) : null,
        unit: "%RH",
        quality: r.humidityQuality,
      },
      mq137Raw: {
        value: r.mq137Raw !== null ? Number(r.mq137Raw) : null,
        unit: "raw",
        quality: r.mq137Quality,
      },
      mq136Raw: {
        value: r.mq136Raw !== null ? Number(r.mq136Raw) : null,
        unit: "raw",
        quality: r.mq136Quality,
      },
      mq4Raw: {
        value: r.mq4Raw !== null ? Number(r.mq4Raw) : null,
        unit: "raw",
        quality: r.mq4Quality,
      },
    },
  };
}
