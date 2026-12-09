import { Prisma } from "@prisma/client";
import { notFound } from "../../../../server/http/errors.ts";
import { jsonResponse } from "../../../../server/http/response.ts";
import { parseIsoDate, validateTimeRangeCalendar } from "../../../../server/http/validation.ts";
import { prisma } from "../../../../server/db/client.ts";
import type { ServiceEnv } from "../../../../server/http/handler.ts";
import type { MetricKey } from "../../../../shared/dataset/freshness-reference.ts";
import type {
  Point,
  RangeSummary,
} from "../../../../shared/telemetry/summary.ts";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MEDIAN_WINDOW_MS = 30_000;

/** Nama kolom konstan: satu-satunya teks yang disisipkan lewat Prisma.raw. */
const METRIC_COLUMNS: Record<MetricKey, string> = {
  mq137: "mq137_raw",
  mq136: "mq136_raw",
  mq4: "mq4_raw",
  temp: "temperature_c",
  hum: "humidity_percent",
};
const METRIC_KEYS = Object.keys(METRIC_COLUMNS) as MetricKey[];

/** Nilai ekstrem diambil sebagai teks numeric agar pencocokan waktunya eksak. */
const AGGREGATES = METRIC_KEYS.map((key) => {
  const column = METRIC_COLUMNS[key];
  return [
    `COUNT(${column}) AS ${key}_count`,
    `AVG(${column})::float8 AS ${key}_avg`,
    `MIN(${column})::text AS ${key}_min`,
    `MAX(${column})::text AS ${key}_max`,
  ].join(", ");
}).join(", ");

/**
 * Statistik semua metrik untuk satu rentang, seluruhnya dihitung di database.
 *
 * Tiga langkah: agregat biasa; satu pindai lagi untuk waktu min/max (kemunculan
 * paling awal); lalu nilai awal/akhir lewat `LIMIT 1` pada indeks waktu. Trik
 * satu pindai dengan MIN/MAX atas array terukur sekitar 20 kali lebih lambat.
 */
async function aggregateRange(
  rows: Prisma.Sql,
): Promise<Pick<RangeSummary, "rows" | "metrics">> {
  const [stats] = await prisma.$queryRaw<Array<Record<string, unknown>>>(
    Prisma.sql`SELECT COUNT(*) AS total_count, ${Prisma.raw(AGGREGATES)} ${rows}`,
  );

  const extremeTimes = METRIC_KEYS.flatMap((key) =>
    (["min", "max"] as const).map(
      (kind) => Prisma.sql`MIN(measured_at) FILTER (
        WHERE ${Prisma.raw(METRIC_COLUMNS[key])} = ${stats[`${key}_${kind}`]}::numeric
      ) AS ${Prisma.raw(`${key}_${kind}`)}`,
    ),
  );
  const [times] = await prisma.$queryRaw<Array<Record<string, Date | null>>>(
    Prisma.sql`SELECT ${Prisma.join(extremeTimes)} ${rows}`,
  );

  const extreme = (key: MetricKey, kind: "min" | "max"): Point | null => {
    const at = times[`${key}_${kind}`];
    return at
      ? { value: Number(stats[`${key}_${kind}`]), at: at.toISOString() }
      : null;
  };

  const edge = async (
    key: MetricKey,
    direction: "ASC" | "DESC",
  ): Promise<Point | null> => {
    const column = Prisma.raw(METRIC_COLUMNS[key]);
    const order = Prisma.raw(
      `measured_at ${direction}, received_at ${direction}, history_sequence ${direction}`,
    );
    const [row] = await prisma.$queryRaw<
      Array<{ value: number; measured_at: Date }>
    >(Prisma.sql`
      SELECT ${column}::float8 AS value, measured_at ${rows}
        AND ${column} IS NOT NULL
      ORDER BY ${order}
      LIMIT 1
    `);
    return row
      ? { value: row.value, at: row.measured_at.toISOString() }
      : null;
  };

  const metrics = {} as RangeSummary["metrics"];
  // Berurutan agar satu permintaan tidak menghabiskan pool koneksi.
  for (const key of METRIC_KEYS) {
    const count = Number(stats[`${key}_count`]);
    // Tanpa nilai, LIMIT 1 akan memindai seluruh rentang tanpa hasil.
    metrics[key] = {
      count,
      first: count ? await edge(key, "ASC") : null,
      last: count ? await edge(key, "DESC") : null,
      min: extreme(key, "min"),
      max: extreme(key, "max"),
      avg: stats[`${key}_avg`] as number | null,
    };
  }
  return { rows: Number(stats.total_count), metrics };
}

/** Sama dengan series: UUID dipakai langsung, ID MQTT dicari dulu. */
async function resolveDeviceId(deviceId: string): Promise<string> {
  if (UUID_REGEX.test(deviceId)) return deviceId;
  const device = await prisma.device.findUnique({
    where: { mqttDeviceId: deviceId },
  });
  if (!device) throw notFound(`Device "${deviceId}" not found`);
  return device.id;
}

export async function getChamberSummary({ request, context }: ServiceEnv<{ chamberId: string }>): Promise<Response> {
  const { chamberId } = await context.params;

  const chamber = await prisma.chamber.findFirst({
    where: UUID_REGEX.test(chamberId)
      ? { id: chamberId }
      : { code: chamberId },
    select: { id: true },
  });
  if (!chamber) {
    throw notFound(`Chamber "${chamberId}" not found`);
  }

  const url = new URL(request.url);
  const from = parseIsoDate(url.searchParams.get("from"), "from", true)!;
  const to = parseIsoDate(url.searchParams.get("to"), "to", true)!;
  validateTimeRangeCalendar(from, to, 1);

  const filterDeviceId = url.searchParams.get("deviceId");
  const deviceFilterSql = filterDeviceId
    ? Prisma.sql`AND device_id = ${await resolveDeviceId(filterDeviceId)}::uuid`
    : Prisma.empty;

  // Filter baris yang sama dengan series, agar ringkasan cocok dengan grafik.
  const rowsBetween = (start: Date) => Prisma.sql`
    FROM sensor_readings
    WHERE chamber_id = ${chamber.id}::uuid
      AND measurement_time_quality IN ('SYNCED', 'RECONSTRUCTED')
      AND measured_at >= ${start}
      AND measured_at <= ${to}
      ${deviceFilterSql}
  `;

  const stats = await aggregateRange(rowsBetween(from));
  // Jendela median dihitung dari `to`, tidak dipotong oleh `from`.
  const [median] = await prisma.$queryRaw<
    Array<{ median: number | null }>
  >(Prisma.sql`
    SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY mq137_raw::float8) AS median
    ${rowsBetween(new Date(to.getTime() - MEDIAN_WINDOW_MS))}
  `);

  const summary: RangeSummary = {
    from: from.toISOString(),
    to: to.toISOString(),
    ...stats,
    mq137Median30s: median.median,
  };

  return jsonResponse(summary);
}
