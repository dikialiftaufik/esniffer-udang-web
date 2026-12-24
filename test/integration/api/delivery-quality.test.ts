import assert from "node:assert";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { GET as groupQuality } from "../../../src/app/api/v1/groups/[groupId]/quality/route.ts";
import { GET as listReadings } from "../../../src/app/api/v1/sessions/[sessionId]/readings/route.ts";
import { hashPassword } from "../../../src/server/auth/password.ts";
import {
  buildSessionCookie,
  createSession as createAuthSession,
} from "../../../src/server/auth/session.ts";
import { allocateHistorySequence, closeDb, prisma } from "../../../src/server/db/client.ts";

const runId = randomUUID().slice(0, 8);
const batchId = "BT-20180505-01";
const groupId = `${batchId}-SR`;
const doneId = "SES-20180505-H0-SR";
const openId = "SES-20180505-H6-SR";
const noDeviceId = "SES-20180505-H12-SR";
const start = new Date("2018-05-05T06:00:00.000Z");
const at = (ms: number) => new Date(start.getTime() + ms);

describe("HTTP API v1: kualitas data tahap dan kelompok", () => {
  const cookies: Record<"VIEWER" | "ADMIN", string> = { VIEWER: "", ADMIN: "" };
  const userIds: string[] = [];
  let chamberId = "";
  let deviceId = "";

  before(async () => {
    for (const role of ["VIEWER", "ADMIN"] as const) {
      const user = await prisma.user.create({
        data: {
          email: `quality-${role.toLowerCase()}-${runId}@esniffer.local`,
          passwordHash: await hashPassword("AdminPass123!"),
          role,
          isActive: true,
        },
      });
      userIds.push(user.id);
      const auth = await createAuthSession(user.id);
      cookies[role] = buildSessionCookie(auth.rawToken, auth.expiresAt).split(";")[0];
    }
    chamberId = (await prisma.chamber.create({ data: { code: `QL-${runId}`, name: "Quality test" } })).id;
    deviceId = (await prisma.device.create({ data: { mqttDeviceId: `quality-${runId}`, name: "Quality test" } })).id;
    const assignmentId = (
      await prisma.deviceAssignment.create({
        data: { chamberId, deviceId, activeFrom: new Date("2000-01-01T00:00:00Z") },
      })
    ).id;
    await prisma.collectionBatch.create({
      data: {
        batchId,
        procuredAtUtc: new Date("2018-05-05T00:30:00Z"),
        marketSource: "Pasar Quality",
        sourceType: "MARKET",
        shrimpCount: 12,
        sizeGrade: 30,
        shrimpLengthCm: 12.5,
        totalWeightG: 400,
        initialCondition: "DEAD",
        initialTempC: 8,
        arrivedAtUtc: new Date("2018-05-05T02:00:00Z"),
        coolerTempMarketC: 1,
        coolerTempLabC: 3,
        operatorId: userIds[0],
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

    const ids: Record<string, string> = {};
    for (const [sessionId, timepointCode, offset, status, device] of [
      [doneId, "H0", 0, "COMPLETE", deviceId],
      [openId, "H6", 3_600_000, "OPEN", deviceId],
      [noDeviceId, "H12", 7_200_000, "INCOMPLETE", null],
    ] as const) {
      const created = await prisma.measurementSession.create({
        data: {
          sessionId,
          groupId,
          batchId,
          chamberId,
          deviceId: device,
          timepointCode,
          elapsedHours: 0,
          startedAtUtc: at(offset),
          endedAtUtc: status === "OPEN" ? null : at(offset + 4000),
          warmupDone: true,
          cleaningDone: status === "COMPLETE",
          status,
        },
      });
      ids[sessionId] = created.id;
    }

    const bootId = randomUUID();
    for (const [name, ms, sequence, linkedTo, quality] of [
      ["a", 0, 1, ids[doneId], "SYNCED"],
      ["b", 500, 2, ids[doneId], "SYNCED"],
      ["unknown", 1000, 3, ids[doneId], "UNKNOWN"],
      ["unlinked", 1500, 4, null, "SYNCED"],
      ["open", 3_600_000, 5, ids[openId], "SYNCED"],
      ["no-device", 7_200_000, 6, ids[noDeviceId], "SYNCED"],
    ] as const) {
      // CHECK database: reading UNKNOWN tanpa waktu, chamber, assignment, dan history.
      const timed = quality === "SYNCED";
      await prisma.sensorReading.create({
        data: {
          chamberId: timed ? chamberId : null,
          deviceId,
          assignmentId: timed ? assignmentId : null,
          messageId: `quality-${runId}-${name}`,
          payloadSha256: "d".repeat(64),
          bootId,
          sequence: BigInt(sequence),
          sampleUptimeMs: BigInt(ms),
          historySequence: timed ? await allocateHistorySequence() : null,
          measuredAt: timed ? at(ms) : null,
          receivedAt: at(ms + 100),
          measurementTimeQuality: quality,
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
    await prisma.sensorReading.deleteMany({ where: { deviceId } });
    await prisma.measurementSession.deleteMany({ where: { batchId } });
    await prisma.sampleGroup.deleteMany({ where: { batchId } });
    await prisma.collectionBatch.deleteMany({ where: { batchId } });
    await prisma.deviceAssignment.deleteMany({ where: { chamberId } });
    await prisma.device.deleteMany({ where: { id: deviceId } });
    await prisma.chamber.deleteMany({ where: { id: chamberId } });
    await prisma.authSession.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await closeDb();
  });

  const request = (cookie?: string) =>
    new Request("http://localhost:3000/api/v1/x", cookie ? { headers: { Cookie: cookie } } : {});
  const readings = async (sessionId: string) =>
    (await listReadings(request(cookies.VIEWER), { params: Promise.resolve({ sessionId }) })).json();
  const quality = (cookie?: string) =>
    groupQuality(request(cookie), { params: Promise.resolve({ groupId }) });

  it("tahap selesai: hanya reading tertaut berwaktu sah yang dihitung", async () => {
    const { data } = await readings(doneId);
    assert.strictEqual(data.quality.stored, 2);
    assert.strictEqual(data.quality.expected, 8);
    assert.strictEqual(data.quality.deliveryPct, 100);
    assert.strictEqual(data.quality.medianLatencyMs, 100);
  });

  it("tahap belum selesai atau tanpa alat: quality null", async () => {
    assert.strictEqual((await readings(openId)).data.quality, null);
    assert.strictEqual((await readings(noDeviceId)).data.quality, null);
  });

  it("kelompok: 401 tanpa sesi; VIEWER dan ADMIN 200 tanpa data mentah", async () => {
    assert.strictEqual((await quality()).status, 401);
    for (const cookie of [cookies.VIEWER, cookies.ADMIN]) {
      const res = await quality(cookie);
      assert.strictEqual(res.status, 200);
      const { data } = await res.json();
      assert.strictEqual(data.stageCount, 1);
      assert.strictEqual(data.stored, 2);
      assert.strictEqual(data.readings, undefined);
    }
  });
});
