import assert from "node:assert";
import { after, before, describe, it } from "node:test";
import { GET as getContextHandler } from "../../../src/app/api/v1/chambers/[chamberId]/context/route.ts";
import { hashPassword } from "../../../src/server/auth/password.ts";
import {
  buildSessionCookie,
  createSession,
} from "../../../src/server/auth/session.ts";
import { closeDb, prisma } from "../../../src/server/db/client.ts";

const PREFIX = "BT-20990707";
const BATCH_A = `${PREFIX}-01`;
const BATCH_B = `${PREFIX}-02`;
const BATCH_C = `${PREFIX}-03`;

describe("HTTP API v1: konteks batch chamber", () => {
  let cookie = "";
  let userId = "";
  const testPrefix = `cx-${Date.now().toString().slice(-6)}`;
  /** main & other menjalankan sesi; empty kosong; assigned hanya punya grup. */
  const codes = {
    main: `CH-${testPrefix}-m`,
    other: `CH-${testPrefix}-o`,
    empty: `CH-${testPrefix}-e`,
    assigned: `CH-${testPrefix}-a`,
    live: `CH-${testPrefix}-l`,
  };
  const ids = {} as Record<keyof typeof codes, string>;

  const base = Date.parse("2099-07-07T00:00:00.000Z");
  const at = (offsetSeconds: number) =>
    new Date(base + offsetSeconds * 1000).toISOString();
  const HOUR = 3600;

  const getContext = (
    chamber: string,
    query: Record<string, string> = {},
    auth = cookie,
  ) =>
    getContextHandler(
      new Request(
        `http://localhost:3000/api/v1/chambers/${chamber}/context?${new URLSearchParams(query)}`,
        { method: "GET", headers: auth ? { Cookie: auth } : {} },
      ),
      { params: Promise.resolve({ chamberId: chamber }) },
    );

  const contextOf = async (chamber: string, atIso?: string) => {
    const res = await getContext(chamber, atIso ? { at: atIso } : {});
    assert.strictEqual(res.status, 200);
    return (await res.json()).data;
  };

  const createBatch = (batchId: string, marketSource: string) =>
    prisma.collectionBatch.create({
      data: {
        batchId,
        procuredAtUtc: new Date("2099-07-06T20:00:00.000Z"),
        departedAtUtc: new Date("2099-07-06T19:00:00.000Z"),
        arrivedAtUtc: new Date("2099-07-06T21:00:00.000Z"),
        marketSource,
        shrimpCount: 10,
        sizeGrade: 25,
        totalWeightG: 400,
        initialCondition: "DEAD",
        initialTempC: 8,
        coolerTempMarketC: 1,
        coolerTempLabC: 3,
        operatorId: userId,
      },
    });

  const createGroup = async (
    batchId: string,
    storageCondition: "ROOM_TEMP" | "COLD",
    chamberId: string,
  ) => {
    const group = await prisma.sampleGroup.create({
      data: {
        groupId: `${batchId}-${storageCondition === "COLD" ? "SD" : "SR"}`,
        batchId,
        chamberId,
        storageCondition,
        targetTempC: 25,
        visualCheck: "NORMAL",
        sampleShrimpCount: 3,
      },
    });
    return group.groupId;
  };

  const createStage = (
    groupId: string,
    timepointCode: string,
    chamberId: string,
    startedAtUtc: string,
    end: { endedAtUtc?: string; durationSeconds?: number } = {},
  ) =>
    prisma.measurementSession.create({
      data: {
        sessionId: `${groupId}-${timepointCode}`,
        groupId,
        batchId: groupId.slice(0, BATCH_A.length),
        chamberId,
        timepointCode,
        elapsedHours: Number(timepointCode.slice(1)),
        startedAtUtc: new Date(startedAtUtc),
        endedAtUtc: end.endedAtUtc ? new Date(end.endedAtUtc) : null,
        durationSeconds: end.durationSeconds ?? null,
      },
    });

  const cleanup = async () => {
    const where = { batchId: { startsWith: PREFIX } };
    await prisma.measurementSession.deleteMany({ where });
    await prisma.sampleGroup.deleteMany({ where });
    await prisma.collectionBatch.deleteMany({ where });
  };

  before(async () => {
    await cleanup();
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

    for (const key of Object.keys(codes) as Array<keyof typeof codes>) {
      const chamber = await prisma.chamber.create({
        data: { code: codes[key], name: `Chamber ${codes[key]}` },
      });
      ids[key] = chamber.id;
    }

    // Batch A: grup ruang di chamber utama, grup dingin di chamber lain.
    await createBatch(BATCH_A, "Pasar A");
    const roomA = await createGroup(BATCH_A, "ROOM_TEMP", ids.main);
    const coldA = await createGroup(BATCH_A, "COLD", ids.other);
    // H0 diselesaikan setelah 10 menit walau rencananya 20 menit.
    await createStage(roomA, "H0", ids.main, at(0), {
      endedAtUtc: at(600),
      durationSeconds: 1200,
    });
    await createStage(coldA, "H0", ids.other, at(HOUR), {
      endedAtUtc: at(HOUR + 600),
    });
    // H6 masih terbuka (durasi rencana), H12 tanpa durasi (default 900 dtk).
    await createStage(roomA, "H6", ids.main, at(6 * HOUR), {
      durationSeconds: 1200,
    });
    await createStage(roomA, "H12", ids.main, at(12 * HOUR));

    // Batch B: berjalan di chamber lain; grup dinginnya belum punya sesi.
    await createBatch(BATCH_B, "Pasar B");
    const roomB = await createGroup(BATCH_B, "ROOM_TEMP", ids.other);
    await createGroup(BATCH_B, "COLD", ids.assigned);
    await createStage(roomB, "H0", ids.other, at(8 * HOUR), {
      durationSeconds: 900,
    });

    // Batch C: sesi yang sedang berjalan menurut jam server.
    await createBatch(BATCH_C, "Pasar C");
    const roomC = await createGroup(BATCH_C, "ROOM_TEMP", ids.live);
    await createStage(
      roomC,
      "H0",
      ids.live,
      new Date(Date.now() - 60_000).toISOString(),
      { durationSeconds: 900 },
    );
  });

  after(async () => {
    await cleanup();
    await prisma.chamber.deleteMany({
      where: { id: { in: Object.values(ids) } },
    });
    await prisma.authSession.deleteMany({ where: { userId } });
    await prisma.user.delete({ where: { id: userId } });
    await closeDb();
  });

  it("chamber tanpa batch mengembalikan konteks kosong", async () => {
    assert.deepStrictEqual(await contextOf(codes.empty, at(0)), {
      batch: null,
      groups: [],
      activeSession: null,
    });
  });

  it("menghitung tahap grup sampai `at`", async () => {
    assert.deepStrictEqual(await contextOf(codes.main, at(7 * HOUR)), {
      batch: { batchId: BATCH_A, marketSource: "Pasar A", locked: false },
      groups: [
        { storageCondition: "ROOM_TEMP", stageNumber: 2, timepointCode: "H6" },
        { storageCondition: "COLD", stageNumber: 1, timepointCode: "H0" },
      ],
      activeSession: null,
    });
  });

  it("menerima UUID chamber dan melewatkan grup yang belum mulai", async () => {
    const data = await contextOf(ids.main, at(60));
    assert.deepStrictEqual(data.groups, [
      { storageCondition: "ROOM_TEMP", stageNumber: 1, timepointCode: "H0" },
    ]);
  });

  it("mengisi activeSession selama sesi berjalan", async () => {
    const expected = {
      sessionId: `${BATCH_A}-SR-H6`,
      storageCondition: "ROOM_TEMP",
      startedAtUtc: at(6 * HOUR),
      endsAtUtc: at(6 * HOUR + 1200),
    };
    // Detik mulai ikut berjalan.
    for (const offset of [0, 600, 1199]) {
      const data = await contextOf(codes.main, at(6 * HOUR + offset));
      assert.deepStrictEqual(data.activeSession, expected);
    }
  });

  it("mengosongkan activeSession di luar jendela sesi", async () => {
    const offsets = [
      -1, // sebelum sesi pertama
      600, // tepat saat H0 diselesaikan
      900, // H0 sudah selesai walau durasi rencananya belum habis
      6 * HOUR - 1,
      6 * HOUR + 1200, // batas akhir tidak termasuk
      6 * HOUR + 1201,
    ];
    for (const offset of offsets) {
      const data = await contextOf(codes.main, at(offset));
      assert.strictEqual(data.activeSession, null, `offset ${offset}`);
    }
  });

  it("memakai 900 detik bila waktu selesai dan durasi kosong", async () => {
    const running = await contextOf(codes.main, at(12 * HOUR + 899));
    assert.strictEqual(running.activeSession.endsAtUtc, at(12 * HOUR + 900));
    const done = await contextOf(codes.main, at(12 * HOUR + 901));
    assert.strictEqual(done.activeSession, null);
  });

  it("tidak mengambil sesi chamber lain", async () => {
    // Chamber lain sedang menjalankan batch B pada saat ini.
    const main = await contextOf(codes.main, at(8 * HOUR + 60));
    assert.strictEqual(main.batch.batchId, BATCH_A);
    assert.strictEqual(main.activeSession, null);

    const other = await contextOf(codes.other, at(8 * HOUR + 60));
    assert.strictEqual(other.batch.batchId, BATCH_B);
    assert.strictEqual(other.activeSession.sessionId, `${BATCH_B}-SR-H0`);
  });

  it("memakai grup yang ditempatkan bila chamber belum punya sesi", async () => {
    assert.deepStrictEqual(await contextOf(codes.assigned, at(0)), {
      batch: { batchId: BATCH_B, marketSource: "Pasar B", locked: false },
      groups: [],
      activeSession: null,
    });
  });

  it("grup yang ditempatkan sesudah `at` tidak dipakai", async () => {
    // Grup dibuat sekarang: riwayat sebelum itu belum punya batch.
    assert.deepStrictEqual(
      await contextOf(codes.assigned, "2020-01-01T00:00:00.000Z"),
      { batch: null, groups: [], activeSession: null },
    );
  });

  it("memakai waktu sekarang bila `at` tidak dikirim", async () => {
    const data = await contextOf(codes.live);
    assert.strictEqual(data.activeSession.sessionId, `${BATCH_C}-SR-H0`);
  });

  it("menandai batch yang terkunci", async () => {
    await prisma.collectionBatch.update({
      where: { batchId: BATCH_C },
      data: { lockedAt: new Date() },
    });
    const data = await contextOf(codes.live);
    assert.strictEqual(data.batch.locked, true);
  });

  it("menolak input yang salah", async () => {
    assert.strictEqual((await getContext(codes.main, {}, "")).status, 401);
    assert.strictEqual((await getContext("CH-tidak-ada")).status, 404);
    const res = await getContext(codes.main, { at: "kemarin" });
    assert.strictEqual(res.status, 422);
  });
});
