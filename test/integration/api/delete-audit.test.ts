import assert from "node:assert";
import { randomUUID } from "node:crypto";
import { after, before, beforeEach, describe, it } from "node:test";
import { DELETE as deleteBatchRoute } from "../../../src/app/api/v1/batches/[batchId]/route.ts";
import { POST as bulkDelete } from "../../../src/app/api/v1/batches/bulk-delete/route.ts";
import { PATCH as patchGroup } from "../../../src/app/api/v1/groups/[groupId]/route.ts";
import { POST as createSessionRoute } from "../../../src/app/api/v1/groups/[groupId]/sessions/route.ts";
import { DELETE as deleteSessionRoute } from "../../../src/app/api/v1/sessions/[sessionId]/route.ts";
import { hashPassword } from "../../../src/server/auth/password.ts";
import {
  buildSessionCookie,
  createSession as createAuthSession,
} from "../../../src/server/auth/session.ts";
import { allocateHistorySequence, closeDb, prisma } from "../../../src/server/db/client.ts";

const runId = randomUUID().slice(0, 8);
const batchId = "BT-20190911-01";
const groupId = `${batchId}-SR`;
const sessionId = `${batchId}-H0-SR`;

describe("HTTP API v1: penghapusan yang tercatat dan input yang tahan salah", () => {
  let cookie = "";
  let userId = "";
  let chamberId = "";
  let deviceId = "";
  let assignmentId = "";

  const request = (method: string, body?: string, query = "") =>
    new Request(`http://localhost:3000/api/v1/x${query}`, {
      method,
      headers: {
        Cookie: cookie,
        Origin: "http://localhost:3000",
        Host: "localhost:3000",
        "Content-Type": "application/json",
      },
      body,
    });
  const call = async (handler: unknown, req: Request, params: object = {}) => {
    const run = handler as (r: Request, c: { params: Promise<object> }) => Promise<Response>;
    const res = await run(req, { params: Promise.resolve(params) });
    return { status: res.status, body: await res.json() };
  };

  const cleanBatch = async () => {
    await prisma.sensorReading.deleteMany({ where: { deviceId } });
    await prisma.measurementSession.deleteMany({ where: { batchId } });
    await prisma.sampleGroup.deleteMany({ where: { batchId } });
    await prisma.collectionBatch.deleteMany({ where: { batchId } });
  };

  before(async () => {
    const user = await prisma.user.create({
      data: {
        email: `audit-${runId}@esniffer.local`,
        passwordHash: await hashPassword("AdminPass123!"),
        role: "ADMIN",
        isActive: true,
      },
    });
    userId = user.id;
    const auth = await createAuthSession(user.id);
    cookie = buildSessionCookie(auth.rawToken, auth.expiresAt).split(";")[0];
    chamberId = (await prisma.chamber.create({ data: { code: `AU-${runId}`, name: "Audit test" } })).id;
    deviceId = (await prisma.device.create({ data: { mqttDeviceId: `audit-${runId}`, name: "Audit test" } })).id;
    assignmentId = (
      await prisma.deviceAssignment.create({
        data: { chamberId, deviceId, activeFrom: new Date("2000-01-01T00:00:00Z") },
      })
    ).id;
  });

  beforeEach(async () => {
    await cleanBatch();
    await prisma.collectionBatch.create({
      data: {
        batchId,
        procuredAtUtc: new Date("2019-09-11T00:30:00Z"),
        marketSource: "Pasar Audit",
        sourceType: "MARKET",
        shrimpCount: 12,
        sizeGrade: 30,
        shrimpLengthCm: 12.5,
        totalWeightG: 400,
        initialCondition: "DEAD",
        initialTempC: 8,
        arrivedAtUtc: new Date("2019-09-11T02:00:00Z"),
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
        visualCheck: "NORMAL",
        sampleShrimpCount: 4,
        chamberId,
      },
    });
  });

  after(async () => {
    await cleanBatch();
    await prisma.deviceAssignment.deleteMany({ where: { id: assignmentId } });
    await prisma.device.deleteMany({ where: { id: deviceId } });
    await prisma.chamber.deleteMany({ where: { id: chamberId } });
    await prisma.authSession.deleteMany({ where: { userId } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await closeDb();
  });

  it("hapus tahap dicatat, foto dan reading tetap ada", async () => {
    const session = await prisma.measurementSession.create({
      data: {
        sessionId,
        groupId,
        batchId,
        chamberId,
        deviceId,
        timepointCode: "H0",
        elapsedHours: 0,
        startedAtUtc: new Date("2019-09-11T03:00:00Z"),
        endedAtUtc: new Date("2019-09-11T03:15:00Z"),
        durationSeconds: 900,
        shrimpTempC: 4.5,
        shrimpWeightG: 40,
        status: "COMPLETE",
      },
    });
    await prisma.sessionShrimpMeasurement.createMany({
      data: [4, 5].map((tempC, i) => ({ sessionId, shrimpNo: i + 1, tempC })),
    });
    const url = `uploads/${batchId}/audit-${runId}.jpg`;
    await prisma.batchPhoto.create({
      data: { batchId, groupId, sessionId, url, caption: "tahap", sortOrder: 0 },
    });
    await prisma.sensorReading.create({
      data: {
        deviceId,
        chamberId,
        assignmentId,
        historySequence: await allocateHistorySequence(),
        messageId: `audit-${runId}`,
        payloadSha256: `audit${runId}`.padEnd(64, "0").slice(0, 64),
        bootId: randomUUID(),
        sequence: 1n,
        measuredAt: new Date("2019-09-11T03:05:00Z"),
        measurementTimeQuality: "SYNCED",
        temperatureQuality: "SENSOR_ERROR",
        humidityQuality: "SENSOR_ERROR",
        mq137Quality: "SENSOR_ERROR",
        mq136Quality: "SENSOR_ERROR",
        mq4Quality: "SENSOR_ERROR",
        rawPayload: { test: true },
        batchId,
        sessionId: session.id,
        timepointCode: "H0",
        isBaseline: false,
      },
    });

    const res = await call(deleteSessionRoute, request("DELETE"), { sessionId });
    assert.strictEqual(res.status, 200, JSON.stringify(res.body));

    const revisions = await prisma.batchRevision.findMany({ where: { batchId } });
    assert.strictEqual(revisions.length, 1);
    assert.strictEqual(revisions[0].entity, "session");
    assert.strictEqual(revisions[0].entityId, sessionId);
    assert.deepStrictEqual(revisions[0].after, { deleted: true });
    const before = revisions[0].before as Record<string, unknown>;
    assert.strictEqual(before.timepointCode, "H0");
    assert.strictEqual(before.startedAtUtc, "2019-09-11T03:00:00.000Z");
    assert.strictEqual(before.endedAtUtc, "2019-09-11T03:15:00.000Z");
    assert.deepStrictEqual(before.shrimpTemps, [4, 5]);
    assert.strictEqual(before.shrimpWeightG, 40);
    assert.strictEqual(before.unlinkedReadings, 1);

    const photo = await prisma.batchPhoto.findFirstOrThrow({ where: { batchId, url } });
    assert.strictEqual(photo.sessionId, null);
    const reading = await prisma.sensorReading.findFirstOrThrow({ where: { messageId: `audit-${runId}` } });
    assert.strictEqual(reading.sessionId, null);
    assert.strictEqual(reading.batchId, null);
  });

  it("force=true tanpa confirm yang cocok ditolak 422", async () => {
    for (const query of ["?force=true", "?force=true&confirm=BT-20190911-02"]) {
      const res = await call(deleteBatchRoute, request("DELETE", undefined, query), { batchId });
      assert.strictEqual(res.status, 422, query);
    }
    assert.strictEqual(await prisma.collectionBatch.count({ where: { batchId } }), 1);
    const res = await call(
      deleteBatchRoute,
      request("DELETE", undefined, `?force=true&confirm=${batchId}`),
      { batchId },
    );
    assert.strictEqual(res.status, 200, JSON.stringify(res.body));
  });

  it("bulk-delete dengan body bukan JSON → 422", async () => {
    const res = await call(bulkDelete, request("POST", "bukan json"));
    assert.strictEqual(res.status, 422);
  });

  it("bulk-delete menolak force → 422 dan tidak menghapus apa pun", async () => {
    const res = await call(bulkDelete, request("POST", JSON.stringify({ batchIds: [batchId], force: true })));
    assert.strictEqual(res.status, 422);
    assert.strictEqual(await prisma.collectionBatch.count({ where: { batchId } }), 1);
  });

  it("menurunkan jumlah udang bersamaan tidak meninggalkan suhu di luar baris", async () => {
    await Promise.all([
      call(patchGroup, request("PATCH", JSON.stringify({ sampleShrimpCount: 2 })), { groupId }),
      call(
        createSessionRoute,
        request(
          "POST",
          JSON.stringify({
            timepointCode: "H0",
            chamberId,
            startedAtUtc: "2019-09-11T03:00:00.000Z",
            endedAtUtc: "2019-09-11T03:15:00.000Z",
            autoBackfill: true,
            shrimpTemps: [4, 4, 4, 4],
            shrimpWeightG: 40,
          }),
        ),
        { groupId },
      ),
    ]);
    const group = await prisma.sampleGroup.findUniqueOrThrow({ where: { groupId } });
    const beyond = await prisma.sessionShrimpMeasurement.count({
      where: { session: { groupId }, shrimpNo: { gt: group.sampleShrimpCount } },
    });
    assert.strictEqual(beyond, 0);
  });
});
