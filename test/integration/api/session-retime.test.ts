import assert from "node:assert";
import { randomUUID } from "node:crypto";
import { after, before, beforeEach, describe, it } from "node:test";
import { GET as groupQuality } from "../../../src/app/api/v1/groups/[groupId]/quality/route.ts";
import { POST as createSession } from "../../../src/app/api/v1/groups/[groupId]/sessions/route.ts";
import { PATCH as patchSession } from "../../../src/app/api/v1/sessions/[sessionId]/route.ts";
import { hashPassword } from "../../../src/server/auth/password.ts";
import {
  buildSessionCookie,
  createSession as createAuthSession,
} from "../../../src/server/auth/session.ts";
import { allocateHistorySequence, closeDb, prisma } from "../../../src/server/db/client.ts";
import { seedCalibration } from "../../helpers/calibration.ts";

const runId = randomUUID().slice(0, 8);
const batchId = "BT-20190811-01";
const groupId = `${batchId}-SR`;

describe("HTTP API v1: mengubah waktu tahap", () => {
  let cookie = "";
  let userId = "";
  let chamberId = "";
  let deviceId = "";
  let assignmentId = "";
  /** Awal tahap H0, enam jam sebelum tes; H6 mulai satu jam sesudahnya. */
  let base = 0;

  const at = (seconds: number) => new Date(base + seconds * 1000);
  const iso = (seconds: number) => at(seconds).toISOString();

  const call = async (
    handler: (req: Request, ctx: { params: Promise<never> }) => Promise<Response>,
    method: string,
    params: object,
    payload?: unknown,
  ) => {
    const res = await handler(
      new Request("http://localhost:3000/api/v1/x", {
        method,
        headers: {
          Cookie: cookie,
          Origin: "http://localhost:3000",
          Host: "localhost:3000",
          "Content-Type": "application/json",
        },
        body: payload === undefined ? undefined : JSON.stringify(payload),
      }),
      { params: Promise.resolve(params) as Promise<never> },
    );
    return { status: res.status, body: await res.json() };
  };
  const patch = (sessionId: string, payload: unknown) =>
    call(patchSession, "PATCH", { sessionId }, payload);
  const expectedStored = async () =>
    (await call(groupQuality, "GET", { groupId })).body.data.expected as number;

  const addReading = async (seconds: number, mq137 = 100) =>
    (
      await prisma.sensorReading.create({
        data: {
          chamberId,
          deviceId,
          assignmentId,
          messageId: `retime-${runId}-${randomUUID()}`,
          payloadSha256: "d".repeat(64),
          bootId: randomUUID(),
          sequence: 1n,
          historySequence: await allocateHistorySequence(),
          measuredAt: at(seconds),
          measurementTimeQuality: "SYNCED",
          temperatureC: 25,
          temperatureQuality: "OK",
          humidityPercent: 65,
          humidityQuality: "OK",
          mq137Raw: mq137,
          mq137Quality: "OK",
          mq136Raw: 200,
          mq136Quality: "OK",
          mq4Raw: 300,
          mq4Quality: "OK",
          rawPayload: {},
        },
      })
    ).id;

  /** Tahap retrospektif 900 detik; reading di rentangnya langsung tertaut. */
  const pastSession = async (timepointCode: string, startSeconds: number) => {
    const res = await call(createSession, "POST", { groupId }, {
      chamberId,
      shrimpTempC: 5,
      shrimpWeightG: 40,
      timepointCode,
      startedAtUtc: iso(startSeconds),
      endedAtUtc: iso(startSeconds + 900),
    });
    assert.strictEqual(res.status, 201, JSON.stringify(res.body));
    return res.body.data.sessionId as string;
  };
  const stored = (sessionId: string) =>
    prisma.measurementSession.findUniqueOrThrow({ where: { sessionId } });
  const sessionOf = async (readingId: string) =>
    (await prisma.sensorReading.findUniqueOrThrow({ where: { id: readingId } })).sessionId;
  const totalReadings = () => prisma.sensorReading.count({ where: { deviceId } });
  const revisions = () => prisma.batchRevision.findMany({ where: { batchId } });

  const clear = async () => {
    await prisma.sensorReading.deleteMany({ where: { deviceId } });
    await prisma.measurementSession.deleteMany({ where: { batchId } });
    await prisma.batchRevision.deleteMany({ where: { batchId } });
  };

  before(async () => {
    const user = await prisma.user.create({
      data: {
        email: `retime-${runId}@esniffer.local`,
        passwordHash: await hashPassword("AdminPass123!"),
        role: "ADMIN",
        isActive: true,
      },
    });
    userId = user.id;
    const auth = await createAuthSession(user.id);
    cookie = buildSessionCookie(auth.rawToken, auth.expiresAt).split(";")[0];
    chamberId = (await prisma.chamber.create({ data: { code: `RT-${runId}`, name: "Retime test" } })).id;
    deviceId = (await prisma.device.create({ data: { mqttDeviceId: `retime-${runId}`, name: "Retime test" } })).id;
    assignmentId = (
      await prisma.deviceAssignment.create({
        data: { chamberId, deviceId, activeFrom: new Date("2000-01-01T00:00:00Z") },
      })
    ).id;
    await prisma.collectionBatch.create({
      data: {
        batchId,
        procuredAtUtc: new Date("2019-08-11T00:30:00Z"),
        marketSource: "Pasar Retime",
        sourceType: "MARKET",
        shrimpCount: 12,
        sizeGrade: 30,
        shrimpLengthCm: 12.5,
        totalWeightG: 400,
        initialCondition: "DEAD",
        initialTempC: 8,
        arrivedAtUtc: new Date("2019-08-11T02:00:00Z"),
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
    await clear();
    base = Date.now() - 6 * 3600_000;
  });

  after(async () => {
    await clear();
    await prisma.groupCalibration.deleteMany({ where: { groupId } });
    await prisma.sampleGroup.deleteMany({ where: { batchId } });
    await prisma.collectionBatch.deleteMany({ where: { batchId } });
    await prisma.deviceAssignment.deleteMany({ where: { deviceId } });
    await prisma.device.deleteMany({ where: { id: deviceId } });
    await prisma.chamber.deleteMany({ where: { id: chamberId } });
    await prisma.authSession.deleteMany({ where: { userId } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await closeDb();
  });

  it("menautkan ulang, menghitung ulang, dan mencatat revisi tanpa menghapus reading", async () => {
    const early = await addReading(10, 100);
    const kept = await addReading(600, 150);
    const late = await addReading(1000, 400);
    const sessionId = await pastSession("H0", 0);
    const { id, baselineMq137 } = await stored(sessionId);
    assert.strictEqual(Number(baselineMq137), 100);
    assert.strictEqual(await sessionOf(late), null);
    const expectedBefore = await expectedStored();

    const res = await patch(sessionId, { startedAtUtc: iso(595), endedAtUtc: iso(1195) });
    assert.strictEqual(res.status, 200, JSON.stringify(res.body));

    assert.strictEqual(await sessionOf(early), null);
    assert.strictEqual(await sessionOf(kept), id);
    assert.strictEqual(await sessionOf(late), id);
    const released = await prisma.sensorReading.findUniqueOrThrow({ where: { id: early } });
    assert.deepStrictEqual(
      [released.batchId, released.timepointCode, released.isBaseline],
      [null, null, null],
    );
    assert.strictEqual(await totalReadings(), 3);
    const session = await stored(sessionId);
    assert.strictEqual(session.durationSeconds, 600);
    assert.strictEqual(Number(session.baselineMq137), 150);
    assert.strictEqual(session.status, "COMPLETE");
    assert.strictEqual(await expectedStored(), expectedBefore - 600);

    const [revision, ...rest] = await revisions();
    assert.strictEqual(rest.length, 0);
    const beforeValue = revision.before as Record<string, unknown>;
    const afterValue = revision.after as Record<string, unknown>;
    assert.deepStrictEqual(
      [beforeValue.startedAtUtc, beforeValue.endedAtUtc, beforeValue.linkedReadings],
      [iso(0), iso(900), 2],
    );
    assert.deepStrictEqual(
      [afterValue.startedAtUtc, afterValue.endedAtUtc, afterValue.linkedReadings],
      [iso(595), iso(1195), 2],
    );
  });

  it("menolak rentang yang menimpa tahap lain dan tidak menyentuh tautan keduanya", async () => {
    const first = await addReading(600);
    const second = await addReading(3700);
    const h0 = await pastSession("H0", 0);
    const h6 = await pastSession("H6", 3600);

    const res = await patch(h6, { startedAtUtc: iso(300), endedAtUtc: iso(1200) });
    assert.strictEqual(res.status, 409, JSON.stringify(res.body));
    assert.strictEqual(await sessionOf(first), (await stored(h0)).id);
    assert.strictEqual(await sessionOf(second), (await stored(h6)).id);
    assert.strictEqual((await revisions()).length, 0);
  });

  it("menolak waktu mulai yang mendahului pembelian atau urutan timepoint", async () => {
    const h0 = await pastSession("H0", 0);
    const h6 = await pastSession("H6", 3600);
    const purchase = new Date("2019-08-11T00:30:00Z").getTime();
    const cases: Array<[string, object, RegExp]> = [
      [
        h0,
        {
          startedAtUtc: new Date(purchase - 3600_000).toISOString(),
          endedAtUtc: new Date(purchase - 2700_000).toISOString(),
        },
        /sebelum udang dibeli/,
      ],
      [h0, { startedAtUtc: iso(5400), endedAtUtc: iso(6300) }, /sebelum tahap H6/],
      [h6, { startedAtUtc: iso(-1800), endedAtUtc: iso(-900) }, /setelah tahap H0/],
    ];
    for (const [sessionId, payload, reason] of cases) {
      const res = await patch(sessionId, payload);
      assert.strictEqual(res.status, 422, JSON.stringify(res.body));
      assert.match(res.body.error.message, reason);
    }
    const created = await call(createSession, "POST", { groupId }, {
      chamberId,
      shrimpTempC: 5,
      shrimpWeightG: 40,
      timepointCode: "H12",
      startedAtUtc: iso(1800),
      endedAtUtc: iso(2700),
    });
    assert.strictEqual(created.status, 422, JSON.stringify(created.body));
    assert.match(created.body.error.message, /setelah tahap H6/);
    assert.strictEqual((await revisions()).length, 0);
  });

  it("menolak waktu tidak sah dan rentang tanpa data; tidak ada yang berubah", async () => {
    const reading = await addReading(600);
    const sessionId = await pastSession("H0", 0);
    const original = await stored(sessionId);

    for (const payload of [
      { startedAtUtc: iso(900) },
      { endedAtUtc: iso(30) },
      { endedAtUtc: iso(7201) },
      { startedAtUtc: iso(6 * 3600), endedAtUtc: iso(6 * 3600 + 900) },
      // Salah ketik tanggal: rentang sah tetapi kosong.
      { startedAtUtc: iso(-86_400), endedAtUtc: iso(-86_400 + 900) },
    ]) {
      const res = await patch(sessionId, payload);
      assert.strictEqual(res.status, 422, JSON.stringify([payload, res.body]));
    }

    assert.deepStrictEqual(await stored(sessionId), original);
    assert.strictEqual(await sessionOf(reading), original.id);
    assert.strictEqual((await revisions()).length, 0);
  });

  it("menolak rentang kosong bagi tahap lama yang datanya tampil tetapi belum tertaut", async () => {
    const sessionId = await pastSession("H0", 0);
    const reading = await addReading(600);
    const original = await stored(sessionId);

    const res = await patch(sessionId, { startedAtUtc: iso(-86_400), endedAtUtc: iso(-86_400 + 900) });
    assert.strictEqual(res.status, 422, JSON.stringify(res.body));
    assert.deepStrictEqual(await stored(sessionId), original);
    assert.strictEqual(await sessionOf(reading), null);
    assert.strictEqual((await revisions()).length, 0);
  });

  it("menolak penyempitan ke sub-rentang kosong; tautan tetap", async () => {
    const reading = await addReading(600);
    const sessionId = await pastSession("H0", 0);
    const original = await stored(sessionId);

    const res = await patch(sessionId, { endedAtUtc: iso(300) });
    assert.strictEqual(res.status, 422, JSON.stringify(res.body));
    assert.deepStrictEqual(await stored(sessionId), original);
    assert.strictEqual(await sessionOf(reading), original.id);
    assert.strictEqual((await revisions()).length, 0);
  });

  it("waktu yang dikirim tanpa berubah tidak menautkan ulang", async () => {
    await addReading(600);
    const sessionId = await pastSession("H0", 0);
    const late = await addReading(700);

    const same = await patch(sessionId, { startedAtUtc: iso(0), endedAtUtc: iso(900) });
    assert.strictEqual(same.status, 200, JSON.stringify(same.body));
    const corrected = await patch(sessionId, { shrimpWeightG: 41 });
    assert.strictEqual(corrected.status, 200, JSON.stringify(corrected.body));
    assert.strictEqual(await sessionOf(late), null);
    assert.strictEqual((await revisions()).length, 1);
  });

  it("menolak mengubah waktu tahap yang masih berjalan", async () => {
    await seedCalibration(batchId, groupId);
    const res = await call(createSession, "POST", { groupId }, {
      chamberId,
      shrimpTempC: 5,
      shrimpWeightG: 40,
      timepointCode: "H0",
    });
    assert.strictEqual(res.status, 201, JSON.stringify(res.body));
    const sessionId = res.body.data.sessionId as string;

    const patched = await patch(sessionId, { startedAtUtc: iso(0) });
    assert.strictEqual(patched.status, 409, JSON.stringify(patched.body));
    assert.strictEqual((await stored(sessionId)).status, "OPEN");
  });
});
