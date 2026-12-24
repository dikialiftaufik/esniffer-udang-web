import assert from "node:assert";
import { after, before, describe, it } from "node:test";
import { GET as getDetail, PATCH as patchBatch } from "../../../src/app/api/v1/batches/[batchId]/route.ts";
import { GET as exportCsv } from "../../../src/app/api/v1/batches/[batchId]/export/route.ts";
import { POST as createBatch } from "../../../src/app/api/v1/batches/route.ts";
import { hashPassword } from "../../../src/server/auth/password.ts";
import { buildSessionCookie, createSession as createAuthSession } from "../../../src/server/auth/session.ts";
import { closeDb, prisma } from "../../../src/server/db/client.ts";
import { DATASET_METADATA_CSV_HEADERS } from "../../../src/server/export/csv.ts";

const PREFIX = "BT-20200303";
const wib = (time: string) => new Date(`2020-03-03T${time}:00+07:00`).toISOString();
const rows = (visuals: string[]) =>
  visuals.map((visualCheck, i) => ({ no: i + 1, tempC: 2 + i, lengthCm: 10 + i, visualCheck }));

function body(overrides: Record<string, unknown> = {}) {
  return {
    departedAtUtc: wib("06:00"),
    procuredAtUtc: wib("07:00"),
    arrivedAtUtc: wib("08:00"),
    departureLocation: "Lab Sensor",
    buyerName: "Sari",
    buyerEmail: "sari@example.com",
    marketSource: "Ciroyom",
    sourceType: "market",
    shrimpType: "vaname",
    shrimpCount: 3,
    totalWeightG: 90,
    initialCondition: "dead",
    coolerTempDepartureC: 1,
    coolerTempMarketC: 1,
    coolerTempLabC: 1,
    shrimpMeasurements: rows(["normal", "melanosis", "normal"]),
    grouping: { visualCheck: "normal", sampleShrimpCountRoomTemp: 2, sampleShrimpCountCold: 1 },
    ...overrides,
  };
}

describe("HTTP API v1: field v2, per udang, koreksi", () => {
  const tag = Date.now().toString().slice(-6);
  const cookies = { ADMIN: "", VIEWER: "" };
  const userIds: string[] = [];

  const request = (method: string, role: "ADMIN" | "VIEWER", payload?: unknown, query = "") =>
    new Request(`http://localhost:3000/api/v1/batches${query}`, {
      method,
      headers: {
        Cookie: cookies[role],
        Origin: "http://localhost:3000",
        Host: "localhost:3000",
        "Content-Type": "application/json",
      },
      body: payload === undefined ? undefined : JSON.stringify(payload),
    });
  const ctx = (batchId: string) => ({ params: Promise.resolve({ batchId }) });
  const create = async (overrides?: Record<string, unknown>) => {
    const res = await createBatch(request("POST", "ADMIN", body(overrides)), { params: Promise.resolve({}) });
    return { status: res.status, ...(await res.json()) };
  };
  const patch = async (batchId: string, payload: unknown) => {
    const res = await patchBatch(request("PATCH", "ADMIN", payload), ctx(batchId));
    return { status: res.status, ...(await res.json()) };
  };
  const detail = async (batchId: string, role: "ADMIN" | "VIEWER" = "ADMIN") =>
    (await (await getDetail(request("GET", role), ctx(batchId))).json()).data;

  before(async () => {
    const passwordHash = await hashPassword("AdminPass123!");
    for (const role of ["ADMIN", "VIEWER"] as const) {
      const user = await prisma.user.create({
        data: { email: `v2-${role.toLowerCase()}-${tag}@esniffer.local`, passwordHash, role, isActive: true },
      });
      userIds.push(user.id);
      const session = await createAuthSession(user.id);
      cookies[role] = buildSessionCookie(session.rawToken, session.expiresAt).split(";")[0];
    }
  });

  after(async () => {
    const where = { batchId: { startsWith: PREFIX } };
    await prisma.sampleGroup.deleteMany({ where });
    await prisma.collectionBatch.deleteMany({ where });
    await prisma.authSession.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await closeDb();
  });

  it("menyimpan field baru dan baris per udang; email hanya untuk ADMIN", async () => {
    const created = await create();
    assert.strictEqual(created.status, 201, JSON.stringify(created));
    const batch = await detail(created.data.batchId);
    assert.strictEqual(batch.departureLocation, "Lab Sensor");
    assert.strictEqual(batch.buyerName, "Sari");
    assert.strictEqual(batch.buyerEmail, "sari@example.com");
    assert.deepStrictEqual(batch.shrimpMeasurements, rows(["normal", "melanosis", "normal"]));
    assert.strictEqual(batch.initialTempC, 3);
    assert.strictEqual(batch.shrimpLengthCm, 11);
    assert.deepStrictEqual(batch.sampleGroups.map((g: { visualCheck: string }) => g.visualCheck), ["melanosis", "melanosis"]);
    assert.strictEqual(batch.revisionId, null);
    assert.strictEqual((await detail(created.data.batchId, "VIEWER")).buyerEmail, null);
  });

  it("menolak pembeli kosong, email rusak, dan baris udang yang tidak lengkap", async () => {
    for (const bad of [
      { buyerName: undefined },
      { departureLocation: " " },
      { buyerEmail: "sari@" },
      { shrimpMeasurements: rows(["normal"]) },
      { shrimpMeasurements: [...rows(["normal", "normal"]), { no: 1, tempC: 1, lengthCm: 1, visualCheck: "normal" }] },
    ]) {
      assert.strictEqual((await create(bad)).status, 422, JSON.stringify(bad));
    }
  });

  it("jendela 05:00–12:00 WIB dan durasi dihitung dari berangkat", async () => {
    const late = { departedAtUtc: wib("10:00"), procuredAtUtc: wib("11:00"), arrivedAtUtc: wib("12:00") };
    assert.strictEqual((await create(late)).status, 201);
    assert.strictEqual((await create({ ...late, arrivedAtUtc: wib("12:01") })).status, 422);
    assert.strictEqual((await create({ departedAtUtc: wib("04:59") })).status, 422);
    const slow = { departedAtUtc: wib("05:00"), procuredAtUtc: wib("07:00"), arrivedAtUtc: wib("08:01") };
    assert.strictEqual((await create(slow)).status, 422);
    assert.strictEqual((await create({ ...slow, deviationAcknowledged: true })).status, 201);
  });

  it("baris lama di luar aturan baru tetap bisa dilengkapi", async () => {
    const { data } = await create();
    await prisma.collectionBatch.update({
      where: { batchId: data.batchId },
      data: {
        departedAtUtc: null, departureLocation: null, buyerName: null, buyerEmail: null,
        coolerTempDepartureC: null, shrimpLengthCm: null,
        procuredAtUtc: new Date(wib("13:00")), arrivedAtUtc: new Date(wib("14:00")),
      },
    });
    await prisma.batchShrimpMeasurement.deleteMany({ where: { batchId: data.batchId } });
    const res = await patch(data.batchId, { buyerName: "Budi" });
    assert.strictEqual(res.status, 200, JSON.stringify(res));
    const batch = await detail(data.batchId);
    assert.strictEqual(batch.buyerName, "Budi");
    assert.strictEqual(batch.departedAtUtc, null);
    assert.strictEqual(batch.departureLocation, null);
    assert.strictEqual(batch.shrimpLengthCm, null);
  });

  it("mencatat revisi dan menolak revisi usang", async () => {
    const { data } = await create();
    const first = await patch(data.batchId, { buyerName: "Budi", baseRevisionId: null });
    assert.strictEqual(first.status, 200);
    const { revisionId } = await detail(data.batchId);
    assert.ok(revisionId);
    assert.strictEqual((await patch(data.batchId, { buyerName: "Cici", baseRevisionId: null })).status, 409);
    assert.strictEqual((await patch(data.batchId, { buyerName: "Cici", baseRevisionId: revisionId })).status, 200);
    const revisions = await prisma.batchRevision.findMany({ where: { batchId: data.batchId }, orderBy: { createdAt: "asc" } });
    assert.deepStrictEqual(revisions.map((r) => r.after), [{ buyerName: "Budi" }, { buyerName: "Cici" }]);
    assert.deepStrictEqual(revisions[0].before, { buyerName: "Sari" });
  });

  it("jumlah udang berubah wajib disertai barisnya; hitungan per suhu terpisah", async () => {
    const { data } = await create();
    assert.strictEqual((await patch(data.batchId, { shrimpCount: 2 })).status, 422);
    const res = await patch(data.batchId, {
      shrimpCount: 4,
      shrimpMeasurements: rows(["normal", "damaged", "normal", "normal"]),
      grouping: { sampleShrimpCountCold: 2 },
    });
    assert.strictEqual(res.status, 200, JSON.stringify(res));
    const batch = await detail(data.batchId);
    assert.strictEqual(batch.shrimpMeasurements.length, 4);
    const byStorage = Object.fromEntries(
      batch.sampleGroups.map((g: { storageCondition: string; sampleShrimpCount: number; visualCheck: string }) =>
        [g.storageCondition, [g.sampleShrimpCount, g.visualCheck]]),
    );
    assert.deepStrictEqual(byStorage, { room_temp: [2, "damaged"], cold: [2, "damaged"] });
  });

  it("menolak kelompok melebihi udang yang dibeli dan pembelian satu ekor", async () => {
    const over = { visualCheck: "normal", sampleShrimpCountRoomTemp: 2, sampleShrimpCountCold: 2 };
    assert.strictEqual((await create({ grouping: over })).status, 422);
    assert.strictEqual((await create({ shrimpCount: 1, shrimpMeasurements: rows(["normal"]) })).status, 422);
    const { data } = await create();
    assert.strictEqual((await patch(data.batchId, { grouping: { sampleShrimpCountCold: 2 } })).status, 422);
  });

  it("locked_at lama tidak mewajibkan alasan; alasan yang dikirim tetap dicatat", async () => {
    const { data } = await create();
    await prisma.collectionBatch.update({ where: { batchId: data.batchId }, data: { lockedAt: new Date() } });
    assert.strictEqual((await patch(data.batchId, { buyerName: "Ani" })).status, 200);
    const res = await patch(data.batchId, { buyerName: "Budi", correctionReason: "salah ketik" });
    assert.strictEqual(res.status, 200, JSON.stringify(res));
    assert.ok((await detail(data.batchId)).lockedAt);
    const revisions = await prisma.batchRevision.findMany({ where: { batchId: data.batchId } });
    assert.deepStrictEqual(revisions.map((r) => r.reason).sort(), ["salah ketik", null].sort());
  });

  it("CSV metadata menambah kolom di akhir dan tidak memuat email", async () => {
    const { data } = await create();
    const res = await exportCsv(request("GET", "ADMIN", undefined, `/${data.batchId}/export?format=metadata`), ctx(data.batchId));
    const [header, first] = (await res.text()).replace("﻿", "").split("\r\n");
    assert.ok(header.split(",").includes("locked_at_wib"));
    assert.deepStrictEqual(DATASET_METADATA_CSV_HEADERS.slice(-7, -6), ["shrimp_weight_g"]);
    assert.ok(header.endsWith("shrimp_weight_g,departure_location,buyer_name,shrimp_temps_c,shrimp_lengths_cm,shrimp_visual_checks,session_shrimp_temps_c"));
    assert.ok(first.endsWith("Lab Sensor,Sari,2;3;4,10;11;12,normal;melanosis;normal,"), first);
    assert.ok(!first.includes("sari@example.com"));
  });
});
