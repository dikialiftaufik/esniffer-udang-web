import assert from "node:assert";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { POST as endTesting } from "../../../src/app/api/v1/batches/[batchId]/end-testing/route.ts";
import { POST as createSession } from "../../../src/app/api/v1/groups/[groupId]/sessions/route.ts";
import { POST as reopenSession } from "../../../src/app/api/v1/sessions/[sessionId]/reopen/route.ts";
import { hashPassword } from "../../../src/server/auth/password.ts";
import {
  buildSessionCookie,
  createSession as createAuthSession,
} from "../../../src/server/auth/session.ts";
import { closeDb, prisma } from "../../../src/server/db/client.ts";

const runId = randomUUID().slice(0, 8);
const PREFIX = "BT-20990808";

describe("HTTP API v1: akhiri pengujian", () => {
  let admin = "";
  let viewer = "";
  let adminId = "";
  const userIds: string[] = [];
  let sequence = 0;

  const post = async (
    handler: (req: Request, ctx: { params: Promise<never> }) => Promise<Response>,
    url: string,
    params: Record<string, string>,
    payload: unknown,
    cookie = admin,
  ) => {
    const res = await handler(
      new Request(`http://localhost:3000${url}`, {
        method: "POST",
        headers: {
          Cookie: cookie,
          Origin: "http://localhost:3000",
          Host: "localhost:3000",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      }),
      { params: Promise.resolve(params as never) },
    );
    return { status: res.status, body: await res.json() };
  };

  const end = (batchId: string, scope: unknown, cookie = admin) =>
    post(endTesting, `/api/v1/batches/${batchId}/end-testing`, { batchId }, { scope }, cookie);

  /** Batch dengan grup SR dan SD, tanpa sesi. */
  const makeBatch = async () => {
    const batchId = `${PREFIX}-${String(++sequence).padStart(2, "0")}`;
    await prisma.collectionBatch.create({
      data: {
        batchId,
        procuredAtUtc: new Date("2099-08-08T00:30:00Z"),
        arrivedAtUtc: new Date("2099-08-08T02:00:00Z"),
        marketSource: "Pasar Akhiri",
        shrimpCount: 12,
        sizeGrade: 30,
        totalWeightG: 400,
        initialCondition: "DEAD",
        initialTempC: 8,
        coolerTempMarketC: 1,
        coolerTempLabC: 3,
        operatorId: adminId,
      },
    });
    for (const [suffix, storageCondition] of [["SR", "ROOM_TEMP"], ["SD", "COLD"]] as const) {
      await prisma.sampleGroup.create({
        data: {
          groupId: `${batchId}-${suffix}`,
          batchId,
          storageCondition,
          targetTempC: suffix === "SR" ? 25 : 4,
          visualCheck: "NORMAL",
          sampleShrimpCount: 3,
        },
      });
    }
    return batchId;
  };

  const addSession = (batchId: string, suffix: "SR" | "SD", status: "OPEN" | "INCOMPLETE") =>
    prisma.measurementSession.create({
      data: {
        sessionId: `SES-${batchId.slice(3)}-H0-${suffix}`,
        groupId: `${batchId}-${suffix}`,
        batchId,
        timepointCode: "H0",
        elapsedHours: 0,
        startedAtUtc: new Date("2099-08-08T03:00:00Z"),
        status,
      },
    });

  const endedOf = async (batchId: string) => {
    const groups = await prisma.sampleGroup.findMany({ where: { batchId } });
    return Object.fromEntries(
      groups.map((g) => [g.groupId.slice(-2), g.endedAtUtc !== null]),
    );
  };

  before(async () => {
    const passwordHash = await hashPassword("AdminPass123!");
    for (const role of ["ADMIN", "VIEWER"] as const) {
      const user = await prisma.user.create({
        data: { email: `end-${role}-${runId}@esniffer.local`, passwordHash, role, isActive: true },
      });
      userIds.push(user.id);
      const s = await createAuthSession(user.id);
      const cookie = buildSessionCookie(s.rawToken, s.expiresAt).split(";")[0];
      if (role === "ADMIN") [admin, adminId] = [cookie, user.id];
      else viewer = cookie;
    }
  });

  after(async () => {
    const where = { batchId: { startsWith: PREFIX } };
    await prisma.measurementSession.deleteMany({ where });
    await prisma.sampleGroup.deleteMany({ where });
    await prisma.collectionBatch.deleteMany({ where });
    await prisma.authSession.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await closeDb();
  });

  it("scope room hanya mengakhiri suhu ruang", async () => {
    const batchId = await makeBatch();
    const res = await end(batchId, "room");
    assert.strictEqual(res.status, 200);
    assert.deepStrictEqual(await endedOf(batchId), { SR: true, SD: false });
    const room = res.body.data.find((g: { groupId: string }) => g.groupId.endsWith("SR"));
    assert.ok(room.endedAtUtc);
  });

  it("scope all mengakhiri sisanya; diulang ditolak 409", async () => {
    const batchId = await makeBatch();
    await end(batchId, "room");
    assert.strictEqual((await end(batchId, "all")).status, 200);
    assert.deepStrictEqual(await endedOf(batchId), { SR: true, SD: true });
    assert.strictEqual((await end(batchId, "all")).status, 409);
    assert.strictEqual((await end(batchId, "cold")).status, 409);
  });

  it("menolak bila ada sesi OPEN tanpa mengubah grup mana pun", async () => {
    const batchId = await makeBatch();
    await addSession(batchId, "SD", "OPEN");
    assert.strictEqual((await end(batchId, "all")).status, 409);
    assert.deepStrictEqual(await endedOf(batchId), { SR: false, SD: false });
  });

  it("menolak batch tidak ada, scope asing, dan viewer; locked_at lama diabaikan", async () => {
    const batchId = await makeBatch();
    assert.strictEqual((await end(batchId, "x")).status, 422);
    assert.strictEqual((await end(batchId, "room", viewer)).status, 403);
    assert.strictEqual((await end(`${PREFIX}-99`, "room")).status, 404);
    await prisma.collectionBatch.update({ where: { batchId }, data: { lockedAt: new Date() } });
    assert.strictEqual((await end(batchId, "room")).status, 200);
    assert.deepStrictEqual(await endedOf(batchId), { SR: true, SD: false });
  });

  it("sesudah diakhiri, sesi baru dan buka ulang ditolak", async () => {
    const batchId = await makeBatch();
    const session = await addSession(batchId, "SR", "INCOMPLETE");
    assert.strictEqual((await end(batchId, "room")).status, 200);

    const created = await post(createSession, `/api/v1/groups/${batchId}-SR/sessions`,
      { groupId: `${batchId}-SR` }, { timepointCode: "H6" });
    assert.strictEqual(created.status, 409);
    assert.match(created.body.error.message, /suhu ruang batch ini sudah diakhiri/);

    const reopened = await post(reopenSession, `/api/v1/sessions/${session.sessionId}/reopen`,
      { sessionId: session.sessionId }, {});
    assert.strictEqual(reopened.status, 409);
    assert.match(reopened.body.error.message, /sudah diakhiri/);
  });
});
