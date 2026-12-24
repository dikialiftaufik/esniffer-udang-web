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
import { closeDb, prisma } from "../../../src/server/db/client.ts";
import { seedCalibration } from "../../helpers/calibration.ts";

const runId = randomUUID().slice(0, 8);
const batchId = "BT-20190808-01";
const groupId = `${batchId}-SR`;
/** ISO timestamp relatif terhadap jam server, dalam detik. */
const fromNow = (seconds: number) => new Date(Date.now() + seconds * 1000).toISOString();

describe("HTTP API v1: waktu selesai sesi di masa depan", () => {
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
        email: `future-${runId}@esniffer.local`,
        passwordHash: await hashPassword("AdminPass123!"),
        role: "ADMIN",
        isActive: true,
      },
    });
    userId = user.id;
    const auth = await createAuthSession(user.id);
    cookie = buildSessionCookie(auth.rawToken, auth.expiresAt).split(";")[0];
    chamberId = (await prisma.chamber.create({ data: { code: `FU-${runId}`, name: "Future test" } })).id;
    deviceId = (await prisma.device.create({ data: { mqttDeviceId: `future-${runId}`, name: "Future test" } })).id;
    await prisma.deviceAssignment.create({
      data: { chamberId, deviceId, activeFrom: new Date("2000-01-01T00:00:00Z") },
    });
    await prisma.collectionBatch.create({
      data: {
        batchId,
        procuredAtUtc: new Date("2019-08-08T00:30:00Z"),
        marketSource: "Pasar Future",
        sourceType: "MARKET",
        shrimpCount: 12,
        sizeGrade: 30,
        shrimpLengthCm: 12.5,
        totalWeightG: 400,
        initialCondition: "DEAD",
        initialTempC: 8,
        arrivedAtUtc: new Date("2019-08-08T02:00:00Z"),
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
    await prisma.measurementSession.deleteMany({ where: { batchId } });
  });

  after(async () => {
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

  const assertRejected = async (res: { status: number; body: { error?: { message?: string } } }) => {
    assert.strictEqual(res.status, 422, JSON.stringify(res.body));
    assert.match(res.body.error?.message ?? "", /masa depan/);
  };

  it("menolak rentang waktu yang waktu selesainya di masa depan", async () => {
    await assertRejected(
      await create({ timepointCode: "H0", startedAtUtc: fromNow(-600), endedAtUtc: fromNow(3600), autoBackfill: true }),
    );
    assert.strictEqual(await prisma.measurementSession.count({ where: { batchId } }), 0);
  });

  it("menolak autoBackfill tanpa endedAtUtc bila durasinya belum lewat", async () => {
    await assertRejected(
      await create({ timepointCode: "H0", startedAtUtc: fromNow(-60), durationSeconds: 900, autoBackfill: true }),
    );
    assert.strictEqual(await prisma.measurementSession.count({ where: { batchId } }), 0);
  });

  it("menolak selesaikan sesi dengan endedAtUtc di masa depan; sesi tetap OPEN", async () => {
    await seedCalibration(batchId, groupId);
    const open = await create({ timepointCode: "H0", startedAtUtc: fromNow(-7200) });
    assert.strictEqual(open.status, 201, JSON.stringify(open.body));
    const sessionId = open.body.data.sessionId;

    await assertRejected(
      await call(completeSession, { sessionId }, { cleaningDone: true, endedAtUtc: fromNow(3600) }),
    );
    const stored = await prisma.measurementSession.findUniqueOrThrow({ where: { sessionId } });
    assert.strictEqual(stored.status, "OPEN");
    assert.strictEqual(stored.endedAtUtc, null);

    // Selisih jam klien dalam toleransi 60 detik tetap diterima.
    const done = await call(completeSession, { sessionId }, { cleaningDone: true, endedAtUtc: fromNow(30) });
    assert.strictEqual(done.status, 200, JSON.stringify(done.body));
  });

  it("menolak durasi di luar 60-7200 detik yang dihitung dari endedAtUtc", async () => {
    const cases = [
      // Tanpa autoBackfill, waktu selesai jauh di depan.
      { startedAtUtc: fromNow(-60), endedAtUtc: fromNow(3 * 86_400) },
      // Rentang waktu lampau yang terlalu panjang atau terlalu pendek.
      { startedAtUtc: fromNow(-20_000), endedAtUtc: fromNow(-9000), autoBackfill: true },
      { startedAtUtc: fromNow(-600), endedAtUtc: fromNow(-570), autoBackfill: true },
    ];
    for (const range of cases) {
      const res = await create({ timepointCode: "H0", ...range });
      assert.strictEqual(res.status, 422, JSON.stringify(res.body));
      assert.match(res.body.error.message, /durationSeconds/);
    }
    assert.strictEqual(await prisma.measurementSession.count({ where: { batchId } }), 0);
  });

  it("menerima rentang waktu yang selesai dalam toleransi 60 detik", async () => {
    const res = await create({ timepointCode: "H0", startedAtUtc: fromNow(-600), endedAtUtc: fromNow(30), autoBackfill: true });
    assert.strictEqual(res.status, 201, JSON.stringify(res.body));
  });
});
