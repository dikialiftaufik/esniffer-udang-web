import assert from "node:assert";
import { randomUUID } from "node:crypto";
import { after, before, beforeEach, describe, it } from "node:test";
import { POST as createSession } from "../../../src/app/api/v1/groups/[groupId]/sessions/route.ts";
import { POST as completeSession } from "../../../src/app/api/v1/sessions/[sessionId]/complete/route.ts";
import { hashPassword } from "../../../src/server/auth/password.ts";
import {
  buildSessionCookie,
  createSession as createAuthSession,
} from "../../../src/server/auth/session.ts";
import { allocateHistorySequence, closeDb, prisma } from "../../../src/server/db/client.ts";
import { seedCalibration } from "../../helpers/calibration.ts";

const runId = randomUUID().slice(0, 8);
const batchId = "BT-20190810-01";
const groupId = `${batchId}-SR`;
/** ISO timestamp relatif terhadap jam server, dalam detik. */
const fromNow = (seconds: number) => new Date(Date.now() + seconds * 1000).toISOString();

describe("HTTP API v1: menyelesaikan sesi", () => {
  let cookie = "";
  let userId = "";
  let chamberId = "";
  let deviceId = "";

  const call = async (
    handler: (req: Request, ctx: { params: Promise<never> }) => Promise<Response>,
    params: object,
    payload: unknown,
  ) => {
    const res = await handler(
      new Request("http://localhost:3000/api/v1/x", {
        method: "POST",
        headers: {
          Cookie: cookie,
          Origin: "http://localhost:3000",
          Host: "localhost:3000",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      }),
      { params: Promise.resolve(params) as Promise<never> },
    );
    return { status: res.status, body: await res.json() };
  };
  const create = (payload: Record<string, unknown>) =>
    call(createSession, { groupId }, { chamberId, shrimpTempC: 5, shrimpWeightG: 40, ...payload });

  before(async () => {
    const user = await prisma.user.create({
      data: {
        email: `complete-${runId}@esniffer.local`,
        passwordHash: await hashPassword("AdminPass123!"),
        role: "ADMIN",
        isActive: true,
      },
    });
    userId = user.id;
    const auth = await createAuthSession(user.id);
    cookie = buildSessionCookie(auth.rawToken, auth.expiresAt).split(";")[0];
    chamberId = (await prisma.chamber.create({ data: { code: `CP-${runId}`, name: "Complete test" } })).id;
    deviceId = (await prisma.device.create({ data: { mqttDeviceId: `complete-${runId}`, name: "Complete test" } })).id;
    await prisma.deviceAssignment.create({
      data: { chamberId, deviceId, activeFrom: new Date("2000-01-01T00:00:00Z") },
    });
    await prisma.collectionBatch.create({
      data: {
        batchId,
        procuredAtUtc: new Date("2019-08-10T00:30:00Z"),
        marketSource: "Pasar Complete",
        sourceType: "MARKET",
        shrimpCount: 12,
        sizeGrade: 30,
        shrimpLengthCm: 12.5,
        totalWeightG: 400,
        initialCondition: "DEAD",
        initialTempC: 8,
        arrivedAtUtc: new Date("2019-08-10T02:00:00Z"),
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
  });

  beforeEach(async () => {
    await prisma.sensorReading.deleteMany({ where: { deviceId } });
    await prisma.measurementSession.deleteMany({ where: { batchId } });
  });

  after(async () => {
    await prisma.sensorReading.deleteMany({ where: { deviceId } });
    await prisma.measurementSession.deleteMany({ where: { batchId } });
    await prisma.sampleGroup.deleteMany({ where: { batchId } });
    await prisma.collectionBatch.deleteMany({ where: { batchId } });
    await prisma.deviceAssignment.deleteMany({ where: { deviceId } });
    await prisma.device.deleteMany({ where: { id: deviceId } });
    await prisma.chamber.deleteMany({ where: { id: chamberId } });
    await prisma.authSession.deleteMany({ where: { userId } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await closeDb();
  });

  /** Sesi OPEN berdurasi 900 detik yang dimulai `agoSeconds` detik lalu. */
  const openSession = async (agoSeconds: number) => {
    await seedCalibration(batchId, groupId);
    const res = await create({ timepointCode: "H0", startedAtUtc: fromNow(-agoSeconds), durationSeconds: 900 });
    assert.strictEqual(res.status, 201, JSON.stringify(res.body));
    return res.body.data.sessionId as string;
  };
  const complete = (sessionId: string, payload: unknown) => call(completeSession, { sessionId }, payload);
  const stored = (sessionId: string) => prisma.measurementSession.findUniqueOrThrow({ where: { sessionId } });
  const assertPlannedEnd = async (sessionId: string) => {
    const s = await stored(sessionId);
    assert.strictEqual(s.endedAtUtc?.getTime(), s.startedAtUtc.getTime() + 900_000);
  };
  const addReading = async (measuredAt: Date, tag: string) => {
    const assignment = await prisma.deviceAssignment.findFirstOrThrow({ where: { deviceId } });
    return prisma.sensorReading.create({
      data: {
        chamberId,
        deviceId,
        assignmentId: assignment.id,
        messageId: `complete-${runId}-${tag}`,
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
      },
    });
  };

  it("memotong waktu selesai ke mulai + durasi; reading sesudahnya tidak ditautkan", async () => {
    const sessionId = await openSession(7200);
    const { id, startedAtUtc } = await stored(sessionId);
    const inside = await addReading(new Date(startedAtUtc.getTime() + 60_000), "in");
    const outside = await addReading(new Date(startedAtUtc.getTime() + 1_000_000), "out");

    const done = await complete(sessionId, { cleaningDone: true });
    assert.strictEqual(done.status, 200, JSON.stringify(done.body));
    await assertPlannedEnd(sessionId);
    const linked = async (readingId: typeof inside.id) =>
      (await prisma.sensorReading.findUniqueOrThrow({ where: { id: readingId } })).sessionId;
    assert.strictEqual(await linked(inside.id), id);
    assert.strictEqual(await linked(outside.id), null);
  });

  it("menolak auto sebelum durasi habis; sesi tetap OPEN", async () => {
    const sessionId = await openSession(60);
    const res = await complete(sessionId, { auto: true });
    assert.strictEqual(res.status, 422, JSON.stringify(res.body));
    const s = await stored(sessionId);
    assert.strictEqual(s.status, "OPEN");
    assert.strictEqual(s.endedAtUtc, null);
  });

  it("auto sesudah durasi habis tidak mengklaim pembersihan", async () => {
    const sessionId = await openSession(7200);
    const res = await complete(sessionId, { auto: true });
    assert.strictEqual(res.status, 200, JSON.stringify(res.body));
    assert.strictEqual(res.body.data.cleaningDone, false);
    await assertPlannedEnd(sessionId);
  });

  it("dua penyelesaian bersamaan menghasilkan satu waktu selesai yang tidak berubah", async () => {
    const sessionId = await openSession(7200);
    const [manual, auto] = await Promise.all([
      complete(sessionId, { cleaningDone: true }),
      complete(sessionId, { auto: true }),
    ]);
    const statuses = [manual.status, auto.status];
    assert.ok(statuses.includes(200), JSON.stringify(statuses));
    assert.ok(statuses.every((s) => s === 200 || s === 409), JSON.stringify(statuses));
    await assertPlannedEnd(sessionId);
    // Konfirmasi manual yang diterima tidak boleh ditimpa panggilan otomatis.
    if (manual.status === 200) assert.strictEqual((await stored(sessionId)).cleaningDone, true);
    assert.strictEqual((await complete(sessionId, { cleaningDone: true })).status, 409);
    await assertPlannedEnd(sessionId);
  });

  it("menolak body bukan JSON dengan 422", async () => {
    const sessionId = await openSession(7200);
    const res = await completeSession(
      new Request("http://localhost:3000/api/v1/x", {
        method: "POST",
        headers: { Cookie: cookie, Origin: "http://localhost:3000", Host: "localhost:3000" },
        body: "bukan json",
      }),
      { params: Promise.resolve({ sessionId }) },
    );
    assert.strictEqual(res.status, 422);
  });
});
