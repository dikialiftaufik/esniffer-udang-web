import assert from "node:assert";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { GET as exportSession } from "../../../src/app/api/v1/sessions/[sessionId]/export/route.ts";
import { GET as listReadings } from "../../../src/app/api/v1/sessions/[sessionId]/readings/route.ts";
import { hashPassword } from "../../../src/server/auth/password.ts";
import {
  buildSessionCookie,
  createSession as createAuthSession,
} from "../../../src/server/auth/session.ts";
import { allocateHistorySequence, closeDb, prisma } from "../../../src/server/db/client.ts";
import { SESSION_READINGS_CSV_HEADERS } from "../../../src/server/export/csv.ts";

const runId = randomUUID().slice(0, 8);
const batchId = "BT-20180404-01";
const groupId = `${batchId}-SR`;
const sessionId = "SES-20180404-H0-SR";
const otherSessionId = "SES-20180404-H6-SR";
const start = new Date("2018-04-04T06:00:00.000Z");
const end = new Date("2018-04-04T06:15:00.000Z");
const at = (seconds: number) => new Date(start.getTime() + seconds * 1000);
const tag = (name: string) => `readings-${runId}-${name}`;

describe("HTTP API v1: pemilihan reading sesi (grafik dan CSV)", () => {
  let cookie = "";
  let userId = "";
  let chamberId = "";
  let deviceId = "";
  let otherDeviceId = "";

  before(async () => {
    const user = await prisma.user.create({
      data: {
        email: `readings-${runId}@esniffer.local`,
        passwordHash: await hashPassword("AdminPass123!"),
        role: "VIEWER",
        isActive: true,
      },
    });
    userId = user.id;
    const auth = await createAuthSession(user.id);
    cookie = buildSessionCookie(auth.rawToken, auth.expiresAt).split(";")[0];
    chamberId = (await prisma.chamber.create({ data: { code: `RD-${runId}`, name: "Readings test" } })).id;
    deviceId = (await prisma.device.create({ data: { mqttDeviceId: `readings-${runId}`, name: "Readings test" } })).id;
    const assignmentId = (
      await prisma.deviceAssignment.create({
        data: { chamberId, deviceId, activeFrom: new Date("2000-01-01T00:00:00Z") },
      })
    ).id;
    // Alat lain yang dulu terpasang di chamber yang sama.
    otherDeviceId = (await prisma.device.create({ data: { mqttDeviceId: `readings2-${runId}`, name: "Readings test 2" } })).id;
    const otherAssignmentId = (
      await prisma.deviceAssignment.create({
        data: {
          chamberId,
          deviceId: otherDeviceId,
          activeFrom: new Date("1990-01-01T00:00:00Z"),
          activeUntil: new Date("1999-01-01T00:00:00Z"),
        },
      })
    ).id;
    await prisma.collectionBatch.create({
      data: {
        batchId,
        procuredAtUtc: new Date("2018-04-04T00:30:00Z"),
        marketSource: "Pasar Readings",
        sourceType: "MARKET",
        shrimpCount: 12,
        sizeGrade: 30,
        shrimpLengthCm: 12.5,
        totalWeightG: 400,
        initialCondition: "DEAD",
        initialTempC: 8,
        arrivedAtUtc: new Date("2018-04-04T02:00:00Z"),
        coolerTempMarketC: 1,
        coolerTempLabC: 3,
        operatorId: userId,
      },
    });
    await prisma.sampleGroup.create({
      data: {
        groupId,
        batchId,
        storageCondition: "ROOM_TEMP",
        targetTempC: 25,
        labTempC: 6,
        visualCheck: "NORMAL",
        labWeightBeforeG: 400,
        labWeightAfterG: 395.5,
        sampleShrimpCount: 4,
      },
    });
    const session = (id: string, timepointCode: string, startedAtUtc: Date, endedAtUtc: Date) =>
      prisma.measurementSession.create({
        data: {
          sessionId: id,
          groupId,
          batchId,
          chamberId,
          deviceId,
          timepointCode,
          elapsedHours: 0,
          startedAtUtc,
          endedAtUtc,
          warmupDone: true,
          cleaningDone: true,
          status: "COMPLETE",
        },
      });
    const own = await session(sessionId, "H0", start, end);
    const other = await session(otherSessionId, "H6", at(3600), at(4500));

    for (const [name, measuredAt, linkedTo] of [
      ["linked", at(10), own.id],
      ["unlinked", at(130), null],
      ["other", at(30), other.id],
      ["at-end", end, null],
      ["other-device", at(40), null],
    ] as const) {
      const foreign = name === "other-device";
      await prisma.sensorReading.create({
        data: {
          chamberId,
          deviceId: foreign ? otherDeviceId : deviceId,
          assignmentId: foreign ? otherAssignmentId : assignmentId,
          messageId: tag(name),
          payloadSha256: "c".repeat(64),
          bootId: randomUUID(),
          sequence: 1n,
          historySequence: await allocateHistorySequence(),
          measuredAt,
          measurementTimeQuality: "SYNCED",
          temperatureC: 25,
          temperatureQuality: "OK",
          humidityPercent: 65,
          humidityQuality: "OK",
          mq137Raw: 100,
          mq137Quality: "OK",
          mq136Raw: 200,
          mq136Quality: "OK",
          mq4Raw: 300,
          mq4Quality: "OK",
          rawPayload: {},
          ...(linkedTo ? { sessionId: linkedTo, batchId } : {}),
        },
      });
    }
  });

  after(async () => {
    await prisma.sensorReading.deleteMany({ where: { deviceId: { in: [deviceId, otherDeviceId] } } });
    await prisma.measurementSession.deleteMany({ where: { batchId } });
    await prisma.sampleGroup.deleteMany({ where: { batchId } });
    await prisma.collectionBatch.deleteMany({ where: { batchId } });
    await prisma.deviceAssignment.deleteMany({ where: { chamberId } });
    await prisma.device.deleteMany({ where: { id: { in: [deviceId, otherDeviceId] } } });
    await prisma.chamber.deleteMany({ where: { id: chamberId } });
    await prisma.authSession.deleteMany({ where: { userId } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await closeDb();
  });

  const call = (handler: typeof listReadings) =>
    handler(new Request("http://localhost:3000/api/v1/x", { headers: { Cookie: cookie } }), {
      params: Promise.resolve({ sessionId }),
    });

  it("grafik: tertaut ikut dan tanpa tautan di [mulai, selesai) ikut; sisanya tidak", async () => {
    const res = await call(listReadings);
    assert.strictEqual(res.status, 200);
    const { data } = await res.json();
    assert.deepStrictEqual(
      data.readings.map((r: { seconds: number }) => r.seconds),
      [10, 130],
    );
    // Reading tanpa tanda baseline: 120 detik pertama baseline, sisanya fase sampel.
    assert.deepStrictEqual(
      data.readings.map((r: { isBaseline: boolean }) => r.isBaseline),
      [true, false],
    );
    for (const [field, value] of [["min", 100], ["max", 100], ["avg", 100]] as const) {
      assert.strictEqual(data.metrics[field].mq137, value);
    }
    assert.strictEqual(data.metrics.avg.temperature, 25);
    assert.strictEqual(data.metrics.avg.humidity, 65);
  });

  it("sesi tanpa alat tetap menampilkan reading chamber yang belum tertaut", async () => {
    await prisma.measurementSession.update({ where: { sessionId }, data: { deviceId: null } });
    try {
      const { data } = await (await call(listReadings)).json();
      assert.deepStrictEqual(
        data.readings.map((r: { seconds: number }) => r.seconds),
        [10, 40, 130],
      );
    } finally {
      await prisma.measurementSession.update({ where: { sessionId }, data: { deviceId } });
    }
  });

  it("CSV sesi memilih reading yang sama; header tidak berubah", async () => {
    const res = await call(exportSession);
    assert.strictEqual(res.status, 200);
    const [header, ...rows] = (await res.text()).replace("\uFEFF", "").split("\r\n").filter(Boolean);
    const columns = header.split(",");
    assert.deepStrictEqual(columns, [...SESSION_READINGS_CSV_HEADERS]);
    assert.deepStrictEqual(
      rows.map((row) => row.split(",")[columns.indexOf("message_id")]),
      [tag("linked"), tag("unlinked")],
    );
    assert.deepStrictEqual(
      rows.map((row) => row.split(",")[columns.indexOf("is_baseline")]),
      ["true", "false"],
    );
  });
});
