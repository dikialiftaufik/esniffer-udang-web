import assert from "node:assert";
import { after, before, describe, it } from "node:test";
import { GET as getDetail } from "../../../src/app/api/v1/batches/[batchId]/route.ts";
import { GET as exportCsv } from "../../../src/app/api/v1/batches/[batchId]/export/route.ts";
import { POST as createBatch } from "../../../src/app/api/v1/batches/route.ts";
import { PATCH as patchBatch } from "../../../src/app/api/v1/batches/[batchId]/route.ts";
import { PUT as calibrate } from "../../../src/app/api/v1/groups/[groupId]/calibration/route.ts";
import { PATCH as patchGroup } from "../../../src/app/api/v1/groups/[groupId]/route.ts";
import { POST as createSessionRoute } from "../../../src/app/api/v1/groups/[groupId]/sessions/route.ts";
import { PATCH as patchSession, DELETE as deleteSessionRoute } from "../../../src/app/api/v1/sessions/[sessionId]/route.ts";
import { hashPassword } from "../../../src/server/auth/password.ts";
import { buildSessionCookie, createSession as createAuthSession } from "../../../src/server/auth/session.ts";
import { closeDb, prisma } from "../../../src/server/db/client.ts";

const PREFIX = "BT-20200404";
const at = (time: string) => new Date(`2020-04-04T${time}:00+07:00`).toISOString();

describe("HTTP API v1: suhu per udang pada sesi", () => {
  const tag = Date.now().toString().slice(-6);
  let cookie = "";
  let userId = "";
  let chamberId = "";
  let deviceId = "";
  let batchId = "";
  let groupId = "";
  let sessionId = "";

  const request = (method: string, payload?: unknown, query = "") =>
    new Request(`http://localhost:3000/api/v1/x${query}`, {
      method,
      headers: { Cookie: cookie, Origin: "http://localhost:3000", Host: "localhost:3000", "Content-Type": "application/json" },
      body: payload === undefined ? undefined : JSON.stringify(payload),
    });
  const call = async (handler: (r: Request, c: never) => Promise<Response>, req: Request, params: object) => {
    const res = await handler(req, { params: Promise.resolve(params) } as never);
    return { status: res.status, ...(await res.json()) };
  };
  const create = (timepointCode: string, start: string, end: string, extra: Record<string, unknown>) =>
    call(createSessionRoute as never, request("POST", {
      timepointCode, chamberId, startedAtUtc: at(start), endedAtUtc: at(end), autoBackfill: true,
      shrimpWeightG: 40, ...extra,
    }), { groupId });
  const patch = (payload: unknown) => call(patchSession as never, request("PATCH", payload), { sessionId });
  const firstSession = async () => {
    const res = await call(getDetail as never, request("GET"), { batchId });
    return res.data.sampleGroups.find((g: { groupId: string }) => g.groupId === groupId).sessions[0];
  };

  before(async () => {
    const user = await prisma.user.create({
      data: { email: `shrimp-${tag}@esniffer.local`, passwordHash: await hashPassword("AdminPass123!"), role: "ADMIN", isActive: true },
    });
    userId = user.id;
    const session = await createAuthSession(user.id);
    cookie = buildSessionCookie(session.rawToken, session.expiresAt).split(";")[0];
    chamberId = (await prisma.chamber.create({ data: { code: `SHR-${tag}`, name: "Shrimp test" } })).id;
    deviceId = (await prisma.device.create({ data: { mqttDeviceId: `shr-${tag}`, name: "Shrimp test" } })).id;
    await prisma.deviceAssignment.create({ data: { chamberId, deviceId, activeFrom: new Date("2000-01-01T00:00:00Z") } });
    const created = await call(createBatch as never, request("POST", {
      departedAtUtc: at("06:00"), procuredAtUtc: at("07:00"), arrivedAtUtc: at("08:00"),
      departureLocation: "Lab", buyerName: "Sari", marketSource: "Ciroyom", sourceType: "market",
      shrimpType: "vaname", shrimpCount: 4, shrimpLengthCm: 10, totalWeightG: 60, initialCondition: "dead",
      initialTempC: 2, coolerTempDepartureC: 1, coolerTempMarketC: 1, coolerTempLabC: 1,
      grouping: { visualCheck: "normal", sampleShrimpCount: 2 },
    }), {});
    assert.strictEqual(created.status, 201, JSON.stringify(created));
    batchId = created.data.batchId;
    groupId = `${batchId}-SR`;
  });

  after(async () => {
    const where = { batchId: { startsWith: PREFIX } };
    await prisma.measurementSession.deleteMany({ where });
    await prisma.sampleGroup.deleteMany({ where });
    await prisma.collectionBatch.deleteMany({ where });
    await prisma.authSession.deleteMany({ where: { userId } });
    await prisma.user.delete({ where: { id: userId } });
    await prisma.deviceAssignment.deleteMany({ where: { deviceId } });
    await prisma.device.delete({ where: { id: deviceId } });
    await prisma.chamber.delete({ where: { id: chamberId } });
    await closeDb();
  });

  it("jumlah suhu harus sama dengan jumlah udang per sesi", async () => {
    assert.strictEqual((await create("H0", "09:00", "09:15", { shrimpTemps: [4] })).status, 422);
  });

  it("menyimpan suhu per udang dan menghitung rata-ratanya di server", async () => {
    const res = await create("H0", "09:00", "09:15", { shrimpTemps: [4, 5], shrimpTempC: 99 });
    assert.strictEqual(res.status, 201, JSON.stringify(res));
    sessionId = res.data.sessionId;
    const session = await firstSession();
    assert.deepStrictEqual(session.shrimpTemps, [4, 5]);
    assert.strictEqual(session.shrimpTempC, 4.5);
  });

  it("koreksi suhu per udang tercatat sebagai revisi sesi", async () => {
    assert.strictEqual((await patch({ shrimpTemps: [6, 8] })).status, 200);
    assert.strictEqual((await firstSession()).shrimpTempC, 7);
    const [revision] = await prisma.batchRevision.findMany({ where: { batchId, entity: "session" } });
    assert.strictEqual(revision.entityId, sessionId);
    assert.deepStrictEqual(revision.before, { shrimpTemps: [4, 5], shrimpTempC: 4.5 });
  });

  it("koreksi sesi dengan revisi basi ditolak 409 dan mengembalikan revisi baru bila berhasil", async () => {
    const detail = await call(getDetail as never, request("GET"), { batchId });
    const base = detail.data.revisionId;
    const first = await patch({ shrimpWeightG: 39, baseRevisionId: base });
    assert.strictEqual(first.status, 200, JSON.stringify(first));
    assert.ok(first.data.revisionId && first.data.revisionId !== base);
    assert.strictEqual((await patch({ shrimpTemps: [1, 1], baseRevisionId: base })).status, 409);
    assert.deepStrictEqual((await firstSession()).shrimpTemps, [6, 8]);
  });

  it("jumlah udang per sesi tidak boleh turun di bawah suhu yang sudah tersimpan", async () => {
    const res = await call(patchBatch as never, request("PATCH", { grouping: { sampleShrimpCountRoomTemp: 1 } }), { batchId });
    assert.strictEqual(res.status, 422, JSON.stringify(res));
    const group = await call(patchGroup as never, request("PATCH", { sampleShrimpCount: 1 }), { groupId });
    assert.strictEqual(group.status, 422, JSON.stringify(group));
    assert.deepStrictEqual((await firstSession()).shrimpTemps, [6, 8]);
  });

  it("mengganti ruang deteksi menghapus kalibrasi ruang sebelumnya", async () => {
    const other = await prisma.chamber.create({ data: { code: `SHR2-${tag}`, name: "Shrimp test 2" } });
    try {
      assert.strictEqual((await call(patchGroup as never, request("PATCH", { chamberId }), { groupId })).status, 200);
      const started = await call(calibrate as never, request("PUT", { action: "start", durations: [1, 1] }), { groupId });
      assert.strictEqual(started.status, 200, JSON.stringify(started));
      const moved = await call(patchGroup as never, request("PATCH", { chamberId: other.id }), { groupId });
      assert.strictEqual(moved.status, 200, JSON.stringify(moved));
      assert.strictEqual(await prisma.groupCalibration.count({ where: { groupId } }), 0);
    } finally {
      await prisma.sampleGroup.update({ where: { groupId }, data: { chamberId } });
      await prisma.chamber.delete({ where: { id: other.id } });
    }
  });

  it("klien lama yang hanya mengirim rata-rata tetap bisa; baris usang dibuang", async () => {
    assert.strictEqual((await patch({ shrimpTempC: 3 })).status, 200);
    const session = await firstSession();
    assert.strictEqual(session.shrimpTempC, 3);
    assert.deepStrictEqual(session.shrimpTemps, []);
  });

  it("locked_at dan status LOCKED lama: koreksi tanpa alasan diterima, status tetap", async () => {
    await prisma.collectionBatch.update({ where: { batchId }, data: { lockedAt: new Date() } });
    await prisma.measurementSession.update({ where: { sessionId }, data: { status: "LOCKED" } });
    assert.strictEqual((await patch({ shrimpWeightG: 41 })).status, 200);
    assert.strictEqual((await patch({ shrimpTemps: [4, 4], correctionReason: "salah catat" })).status, 200);
    assert.strictEqual((await firstSession()).status, "locked");
  });

  it("CSV memuat suhu per udang sesi di kolom terakhir", async () => {
    const res = await exportCsv(request("GET", undefined, "?format=metadata"), { params: Promise.resolve({ batchId }) });
    const lines = (await res.text()).trim().split("\r\n");
    assert.ok(lines[0].endsWith("shrimp_visual_checks,session_shrimp_temps_c"));
    assert.ok(lines.some((line) => line.endsWith(",4;4")), lines.join("\n"));
  });

  it("menghapus sesi ikut menghapus barisnya", async () => {
    await prisma.collectionBatch.update({ where: { batchId }, data: { lockedAt: null } });
    await prisma.measurementSession.update({ where: { sessionId }, data: { status: "COMPLETE" } });
    await call(deleteSessionRoute as never, request("DELETE"), { sessionId });
    assert.strictEqual(await prisma.sessionShrimpMeasurement.count({ where: { sessionId } }), 0);
  });
});
