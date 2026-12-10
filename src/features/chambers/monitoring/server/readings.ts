/**
 * Pemilihan baris pembacaan yang dipakai bersama series (grafik) dan summary
 * (statistik). Aturannya hanya ada di sini agar angka keduanya selalu cocok.
 */

import { Prisma } from "@prisma/client";
import { notFound } from "../../../../server/http/errors.ts";
import { prisma } from "../../../../server/db/client.ts";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** UUID dipakai langsung, ID MQTT dicari dulu. */
export async function resolveDeviceId(deviceId: string): Promise<string> {
  if (UUID_REGEX.test(deviceId)) return deviceId;
  const device = await prisma.device.findUnique({
    where: { mqttDeviceId: deviceId },
  });
  if (!device) throw notFound(`Device "${deviceId}" not found`);
  return device.id;
}

/**
 * Fragmen `FROM … WHERE` untuk pembacaan satu chamber pada `[from, to]` yang
 * waktunya diketahui; `deviceUuid` null berarti semua alat.
 */
export function chamberReadingsBetween(
  chamberId: string,
  from: Date,
  to: Date,
  deviceUuid: string | null,
): Prisma.Sql {
  const deviceFilterSql = deviceUuid
    ? Prisma.sql`AND device_id = ${deviceUuid}::uuid`
    : Prisma.empty;

  return Prisma.sql`
    FROM sensor_readings
    WHERE chamber_id = ${chamberId}::uuid
      AND measurement_time_quality IN ('SYNCED', 'RECONSTRUCTED')
      AND measured_at >= ${from}
      AND measured_at <= ${to}
      ${deviceFilterSql}
  `;
}
