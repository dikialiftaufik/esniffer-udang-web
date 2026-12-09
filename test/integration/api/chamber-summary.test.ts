import assert from "node:assert";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { GET as getSummaryHandler } from "../../../src/app/api/v1/chambers/[chamberId]/summary/route.ts";
import { hashPassword } from "../../../src/server/auth/password.ts";
import {
  buildSessionCookie,
  createSession,
} from "../../../src/server/auth/session.ts";
import {
  allocateHistorySequence,
  closeDb,
  prisma,
} from "../../../src/server/db/client.ts";

describe("HTTP API v1: statistik rentang chamber", () => {
  let cookie = "";
  let userId = "";
  const testPrefix = `sm-${Date.now().toString().slice(-6)}`;
  const chamberCode = `CH-${testPrefix}`;
  let chamberId = "";
  const devices: Array<{ id: string; mqttId: string; assignmentId: string }> =
    [];
  const bootId = randomUUID();

  const base = Date.parse("2026-09-20T10:00:00.000Z");
  const at = (offsetSeconds: number) =>
    new Date(base + offsetSeconds * 1000).toISOString();

  interface Values {
    mq137?: number | null;
    mq136?: number | null;
    mq4?: number | null;
    temp?: number | null;
    hum?: number | null;
  }

  const sensor = (value: number | null | undefined) =>
    value === null || value === undefined
      ? { value: null, quality: "SENSOR_ERROR" as const }
      : { value, quality: "OK" as const };

  const sensorData = (values: Values) => {
    const mq137 = sensor(values.mq137);
    const mq136 = sensor(values.mq136);
    const mq4 = sensor(values.mq4);
    const temp = sensor(values.temp);
    const hum = sensor(values.hum);
    return {
      mq137Raw: mq137.value,
      mq137Quality: mq137.quality,
      mq136Raw: mq136.value,
      mq136Quality: mq136.quality,
      mq4Raw: mq4.value,
      mq4Quality: mq4.quality,
      temperatureC: temp.value,
      temperatureQuality: temp.quality,
      humidityPercent: hum.value,
      humidityQuality: hum.quality,
    };
  };

  let referenceId = "";
  const seed = async (
    offsetSeconds: number,
    values: Values,
    device = 0,
    quality: "SYNCED" | "RECONSTRUCTED" = "SYNCED",
  ) => {
    const measuredAt = new Date(at(offsetSeconds));
    await prisma.$transaction(async (tx) => {
      const sequence = await allocateHistorySequence(tx);
      await tx.sensorReading.create({
        data: {
          deviceId: devices[device].id,
          chamberId,
          assignmentId: devices[device].assignmentId,
          bootId,
          messageId: `summary-${randomUUID()}`,
          payloadSha256: "a".repeat(64),
          sequence,
          historySequence: sequence,
          measuredAt,
          receivedAt: measuredAt,
          measurementTimeQuality: quality,
          ...(quality === "RECONSTRUCTED"
            ? { timeReferenceId: referenceId, timeUncertaintyMs: 1 }
            : {}),
          ...sensorData(values),
          rawPayload: {},
        },
      });
    });
  };

  const getSummary = (
    query: Record<string, string>,
    { chamber = chamberCode, auth = cookie } = {},
  ) =>
    getSummaryHandler(
      new Request(
        `http://localhost:3000/api/v1/chambers/${chamber}/summary?${new URLSearchParams(query)}`,
        { method: "GET", headers: auth ? { Cookie: auth } : {} },
      ),
      { params: Promise.resolve({ chamberId: chamber }) },
    );

  const summaryOf = async (query: Record<string, string>) => {
    const res = await getSummary(query);
    assert.strictEqual(res.status, 200);
    return (await res.json()).data;
  };

  const EMPTY_METRIC = {
    count: 0,
    first: null,
    last: null,
    min: null,
    max: null,
    avg: null,
  };

  before(async () => {
    const user = await prisma.user.create({
      data: {
        email: `viewer-${testPrefix}@esniffer.local`,
        passwordHash: await hashPassword("ViewerPass123!"),
        role: "VIEWER",
        isActive: true,
      },
    });
    userId = user.id;
    const { rawToken, expiresAt } = await createSession(user.id);
    cookie = buildSessionCookie(rawToken, expiresAt).split(";")[0];

    const chamber = await prisma.chamber.create({
      data: { code: chamberCode, name: `Chamber ${testPrefix}` },
    });
    chamberId = chamber.id;

    for (const suffix of ["a", "b"]) {
      const mqttId = `esp32-${testPrefix}-${suffix}`;
      const device = await prisma.device.create({
        data: { mqttDeviceId: mqttId, name: mqttId },
      });
      const assignment = await prisma.deviceAssignment.create({
        data: {
          deviceId: device.id,
          chamberId,
          activeFrom: new Date("2026-09-01T00:00:00Z"),
        },
      });
      devices.push({ id: device.id, mqttId, assignmentId: assignment.id });
    }

    referenceId = (
      await prisma.deviceTimeReference.create({
        data: {
          deviceId: devices[0].id,
          bootId,
          referenceKey: `summary-${testPrefix}`,
          anchorUtc: new Date(base),
          anchorUptimeMs: 0n,
          uncertaintyMs: 1,
          source: "NTP",
        },
      })
    ).id;

    // Kelompok utama: 4 baris berselang 1 detik. Suhu minimum muncul dua kali
    // (t0 dan t2); kelembaban selalu error.
    await seed(0, { mq137: 400, temp: 30, mq4: 100 });
    await seed(1, { mq137: null, temp: 31, mq136: 800, mq4: 300 });
    await seed(2, { mq137: 700, temp: 30, mq4: 300 });
    await seed(3, { mq137: 550, temp: 32, mq4: 200 });
    // Satu baris lama, di luar jendela median 30 detik.
    await seed(-60, { mq137: 10 });
    // Dua alat pada rentang terpisah untuk filter deviceId.
    await seed(3600, { mq137: 100 }, 0);
    await seed(3601, { mq137: 200 }, 1);

    // Median vs rata-rata: [400, 410, 700] → median 410, rata-rata 503,33.
    // Baris 410 RECONSTRUCTED: tanpa baris itu median akan 550.
    await seed(7200, { mq137: 400 });
    await seed(7201, { mq137: 410 }, 0, "RECONSTRUCTED");
    await seed(7202, { mq137: 700 });

    // UNKNOWN tidak punya waktu ukur maupun chamber (CHECK database).
    await prisma.sensorReading.create({
      data: {
        deviceId: devices[0].id,
        bootId,
        messageId: `summary-unknown-${randomUUID()}`,
        payloadSha256: "b".repeat(64),
        sequence: 1n,
        receivedAt: new Date(at(2)),
        measurementTimeQuality: "UNKNOWN",
        ...sensorData({ mq137: 4000, temp: 80 }),
        rawPayload: {},
      },
    });
  });

  after(async () => {
    const ids = devices.map((d) => d.id);
    await prisma.sensorReading.deleteMany({ where: { deviceId: { in: ids } } });
    await prisma.deviceTimeReference.deleteMany({ where: { deviceId: { in: ids } } });
    await prisma.deviceAssignment.deleteMany({
      where: { deviceId: { in: ids } },
    });
    await prisma.device.deleteMany({ where: { id: { in: ids } } });
    await prisma.chamber.deleteMany({ where: { id: chamberId } });
    await prisma.authSession.deleteMany({ where: { userId } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await closeDb();
  });

  it("menghitung statistik dari baris mentah dan mengabaikan null", async () => {
    const data = await summaryOf({ from: at(0), to: at(3) });

    assert.strictEqual(data.from, at(0));
    assert.strictEqual(data.to, at(3));
    assert.strictEqual(data.rows, 4);
    assert.deepStrictEqual(data.metrics.mq137, {
      count: 3,
      first: { value: 400, at: at(0) },
      last: { value: 550, at: at(3) },
      min: { value: 400, at: at(0) },
      max: { value: 700, at: at(2) },
      avg: 550,
    });
    assert.strictEqual(data.mq137Median30s, 550);
  });

  it("memakai kemunculan paling awal saat min/max berulang", async () => {
    const data = await summaryOf({ from: at(0), to: at(3) });

    assert.deepStrictEqual(data.metrics.temp.min, { value: 30, at: at(0) });
    assert.deepStrictEqual(data.metrics.mq4.max, { value: 300, at: at(1) });
    assert.deepStrictEqual(data.metrics.mq136, {
      count: 1,
      first: { value: 800, at: at(1) },
      last: { value: 800, at: at(1) },
      min: { value: 800, at: at(1) },
      max: { value: 800, at: at(1) },
      avg: 800,
    });
    assert.deepStrictEqual(data.metrics.hum, EMPTY_METRIC);
  });

  it("median hanya dari 30 detik sebelum `to`", async () => {
    const wide = await summaryOf({ from: at(-120), to: at(3) });
    assert.strictEqual(wide.rows, 5);
    assert.deepStrictEqual(wide.metrics.mq137.first, {
      value: 10,
      at: at(-60),
    });
    assert.strictEqual(wide.mq137Median30s, 550);

    const quiet = await summaryOf({ from: at(-120), to: at(120) });
    assert.strictEqual(quiet.metrics.mq137.count, 4);
    assert.strictEqual(quiet.mq137Median30s, null);
  });

  it("baris SYNCED dan RECONSTRUCTED sama-sama dihitung, UNKNOWN tidak", async () => {
    const data = await summaryOf({ from: at(7200), to: at(7202) });
    assert.strictEqual(data.rows, 3);
    assert.strictEqual(data.metrics.mq137.count, 3);
    assert.deepStrictEqual(data.metrics.mq137.min, { value: 400, at: at(7200) });
    // UNKNOWN (mq137 4000, suhu 80) tidak pernah masuk rentang mana pun.
    const all = await summaryOf({ from: at(-120), to: at(7202) });
    assert.strictEqual(all.metrics.mq137.max.value, 700);
    assert.strictEqual(all.metrics.temp.max.value, 32);
  });

  it("status memakai median, bukan rata-rata: [400, 410, 700] → 410", async () => {
    const data = await summaryOf({ from: at(7200), to: at(7202) });
    assert.strictEqual(data.mq137Median30s, 410);
    assert.ok(Math.abs(data.metrics.mq137.avg - 1510 / 3) < 1e-9);
  });

  it("rentang kosong menghasilkan null, bukan nol", async () => {
    const data = await summaryOf({ from: at(-7200), to: at(-3600) });

    assert.strictEqual(data.rows, 0);
    for (const key of ["mq137", "mq136", "mq4", "temp", "hum"]) {
      assert.deepStrictEqual(data.metrics[key], EMPTY_METRIC, key);
    }
    assert.strictEqual(data.mq137Median30s, null);
  });

  it("menyaring per alat lewat UUID maupun ID MQTT", async () => {
    const range = { from: at(3600), to: at(3601) };

    const all = await summaryOf(range);
    assert.strictEqual(all.rows, 2);

    for (const deviceId of [devices[1].id, devices[1].mqttId]) {
      const one = await summaryOf({ ...range, deviceId });
      assert.strictEqual(one.rows, 1);
      assert.strictEqual(one.metrics.mq137.avg, 200);
      assert.strictEqual(one.mq137Median30s, 200);
    }

    const unknown = await getSummary({ ...range, deviceId: "esp32-tidak-ada" });
    assert.strictEqual(unknown.status, 404);
  });

  it("menolak parameter yang hilang atau rentang lebih dari 1 tahun (422)", async () => {
    for (const query of [
      { from: at(0) },
      { to: at(0) },
      { from: at(3), to: at(0) },
      { from: "2025-09-19T10:00:00.000Z", to: at(0) },
    ] as Array<Record<string, string>>) {
      const res = await getSummary(query);
      assert.strictEqual(res.status, 422, JSON.stringify(query));
    }

    const oneYear = await getSummary({
      from: "2025-09-20T10:00:00.000Z",
      to: at(0),
    });
    assert.strictEqual(oneYear.status, 200);
  });

  it("chamber tidak ada → 404, tanpa login → 401", async () => {
    const range = { from: at(0), to: at(3) };

    const missing = await getSummary(range, { chamber: "CH-tidak-ada" });
    assert.strictEqual(missing.status, 404);

    const anonymous = await getSummary(range, { auth: "" });
    assert.strictEqual(anonymous.status, 401);
  });
});
