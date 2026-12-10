import assert from "node:assert";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { GET as getExportHandler } from "../../../src/app/api/v1/chambers/[chamberId]/export/route.ts";
import { GET as getHistoryHandler } from "../../../src/app/api/v1/chambers/[chamberId]/history/route.ts";
import { GET as getLatestHandler } from "../../../src/app/api/v1/chambers/[chamberId]/latest/route.ts";
import { GET as getDeviceReadingsHandler } from "../../../src/app/api/v1/devices/[deviceId]/readings/route.ts";
import { hashPassword } from "../../../src/server/auth/password.ts";
import {
  buildSessionCookie,
  createSession,
} from "../../../src/server/auth/session.ts";
import {
  allocateHistorySequence,
  closeDb,
  prisma,
} from "../../../src/server/db/client.ts";

describe("HTTP API v1: Latest Reading, Keyset History, and Device Audit Tests", () => {
  let adminCookie = "";
  let adminUserId = "";
  const testPrefix = `rh-${Date.now().toString().slice(-4)}`;
  const chamberCode = `CH-${testPrefix}`;
  const deviceMqttId = `esp32-${testPrefix}`;
  let chamberId = "";
  let deviceId = "";
  let assignmentId = "";

  const bootId = randomUUID();
  const readingIds: string[] = [];

  before(async () => {
    // 1. Buat user admin & sesi
    const passwordHash = await hashPassword("AdminPass123!");
    const adminUser = await prisma.user.create({
      data: {
        email: `admin-${testPrefix}@esniffer.local`,
        passwordHash,
        role: "ADMIN",
        isActive: true,
      },
    });
    adminUserId = adminUser.id;
    const { rawToken, expiresAt } = await createSession(adminUser.id);
    adminCookie = buildSessionCookie(rawToken, expiresAt).split(";")[0];

    // 2. Buat chamber
    const chamber = await prisma.chamber.create({
      data: {
        code: chamberCode,
        name: `Chamber ${testPrefix}`,
        isActive: true,
      },
    });
    chamberId = chamber.id;

    // 3. Buat device
    const device = await prisma.device.create({
      data: {
        mqttDeviceId: deviceMqttId,
        name: `Device ${testPrefix}`,
        isActive: true,
        connectionState: "ONLINE",
        connectionEvidence: "LIVE_STATUS",
        lastSeenAt: new Date(),
      },
    });
    deviceId = device.id;

    // 4. Buat assignment aktif
    const assignment = await prisma.deviceAssignment.create({
      data: {
        deviceId,
        chamberId,
        activeFrom: new Date("2026-09-01T00:00:00Z"),
        activeUntil: null,
      },
    });
    assignmentId = assignment.id;
  });

  after(async () => {
    // Bersihkan data
    await prisma.sensorReading.deleteMany({ where: { deviceId } });
    await prisma.deviceAssignment.deleteMany({ where: { deviceId } });
    await prisma.device.deleteMany({ where: { id: deviceId } });
    await prisma.chamber.deleteMany({ where: { id: chamberId } });
    await prisma.authSession.deleteMany({ where: { userId: adminUserId } });
    await prisma.user.deleteMany({ where: { id: adminUserId } });
    await closeDb();
  });

  it("1. GET latest saat belum ada reading: reading bernilai null dan freshness unknown", async () => {
    const req = new Request(
      `http://localhost:3000/api/v1/chambers/${chamberCode}/latest`,
      {
        method: "GET",
        headers: { Cookie: adminCookie },
      },
    );

    const res = await getLatestHandler(req, {
      params: Promise.resolve({ chamberId: chamberCode }),
    });
    assert.strictEqual(res.status, 200);

    const body = await res.json();
    assert.strictEqual(body.data.chamber.code, chamberCode);
    assert.strictEqual(body.data.devices.length, 1);

    const devStatus = body.data.devices[0];
    assert.strictEqual(devStatus.connection.state, "ONLINE");
    assert.strictEqual(devStatus.connection.evidence, "LIVE_STATUS");
    assert.strictEqual(devStatus.freshness.state, "unknown");
    assert.strictEqual(devStatus.freshness.ageSeconds, null);
    assert.strictEqual(
      devStatus.reading,
      null,
      "Reading harus null jika belum ada data known-time",
    );
  });

  it("2. Data unknown-time TIDAK dipromosikan sebagai latest chamber", async () => {
    // Insert reading unknown-time (chamber_id = null, measured_at = null)
    const unknownReading = await prisma.sensorReading.create({
      data: {
        deviceId,
        chamberId: null, // unknown-time tidak mengklaim chamber
        messageId: `${bootId}:0000000001`,
        payloadSha256: "a".repeat(64),
        bootId,
        sequence: 1n,
        sampleUptimeMs: 1000n,
        measuredAt: null,
        receivedAt: new Date(),
        measurementTimeQuality: "UNKNOWN",
        temperatureC: 28.5,
        temperatureQuality: "OK",
        humidityPercent: 70.0,
        humidityQuality: "OK",
        mq137Raw: 1500,
        mq137Quality: "OK",
        mq136Raw: null,
        mq136Quality: "SENSOR_ERROR",
        mq4Raw: 800,
        mq4Quality: "OK",
        rawPayload: {},
      },
    });
    readingIds.push(unknownReading.id);

    // Pastikan GET latest chamber tetap mengembalikan reading = null
    const req = new Request(
      `http://localhost:3000/api/v1/chambers/${chamberCode}/latest`,
      {
        method: "GET",
        headers: { Cookie: adminCookie },
      },
    );
    const res = await getLatestHandler(req, {
      params: Promise.resolve({ chamberId: chamberCode }),
    });
    const body = await res.json();
    assert.strictEqual(
      body.data.devices[0].reading,
      null,
      "Unknown-time reading tidak boleh masuk latest",
    );
  });

  it("3. GET latest mengembalikan pemisahan 3 dimensi (koneksi, freshness, kualitas sensor) saat ada reading known-time", async () => {
    const recentMeasuredAt = new Date(Date.now() - 3000); // 3 detik lalu (fresh)
    const seq = await allocateHistorySequence();

    const knownReading = await prisma.sensorReading.create({
      data: {
        deviceId,
        chamberId,
        assignmentId,
        messageId: `${bootId}:0000000002`,
        payloadSha256: "b".repeat(64),
        bootId,
        sequence: 2n,
        sampleUptimeMs: 2000n,
        measuredAt: recentMeasuredAt,
        receivedAt: new Date(),
        measurementTimeQuality: "SYNCED",
        historySequence: seq,
        temperatureC: 26.55,
        temperatureQuality: "OK",
        humidityPercent: 75.2,
        humidityQuality: "OK",
        mq137Raw: 1820,
        mq137Quality: "OK",
        mq136Raw: null,
        mq136Quality: "SENSOR_ERROR",
        mq4Raw: 910,
        mq4Quality: "OK",
        rawPayload: {},
      },
    });
    readingIds.push(knownReading.id);

    const req = new Request(
      `http://localhost:3000/api/v1/chambers/${chamberCode}/latest`,
      {
        method: "GET",
        headers: { Cookie: adminCookie },
      },
    );
    const res = await getLatestHandler(req, {
      params: Promise.resolve({ chamberId: chamberCode }),
    });
    assert.strictEqual(res.status, 200);

    const body = await res.json();
    const dev = body.data.devices[0];

    // Dimensi 1: Koneksi
    assert.strictEqual(dev.connection.state, "ONLINE");
    // Dimensi 2: Freshness
    assert.strictEqual(dev.freshness.state, "fresh");
    assert.ok(
      dev.freshness.ageSeconds !== null && dev.freshness.ageSeconds <= 15,
    );
    // Dimensi 3: Sensor Values & Qualities
    assert.ok(dev.reading);
    assert.strictEqual(dev.reading.values.temperatureC.value, 26.55);
    assert.strictEqual(dev.reading.values.temperatureC.quality, "OK");
    assert.strictEqual(dev.reading.values.mq136Raw.value, null);
    assert.strictEqual(dev.reading.values.mq136Raw.quality, "SENSOR_ERROR");
  });

  it("3b. Sensor yang null pada reading terakhir menyertakan nilai valid terakhir + waktunya", async () => {
    const seq = await allocateHistorySequence();
    const measuredAt = new Date();

    const errorReading = await prisma.sensorReading.create({
      data: {
        deviceId,
        chamberId,
        assignmentId,
        messageId: `${bootId}:0000000050`,
        payloadSha256: "c".repeat(64),
        bootId,
        sequence: 50n,
        sampleUptimeMs: 3000n,
        measuredAt,
        receivedAt: new Date(),
        measurementTimeQuality: "SYNCED",
        historySequence: seq,
        temperatureC: null,
        temperatureQuality: "SENSOR_ERROR",
        humidityPercent: null,
        humidityQuality: "SENSOR_ERROR",
        mq137Raw: null,
        mq137Quality: "SENSOR_ERROR",
        mq136Raw: null,
        mq136Quality: "SENSOR_ERROR",
        mq4Raw: null,
        mq4Quality: "SENSOR_ERROR",
        rawPayload: {},
      },
    });
    readingIds.push(errorReading.id);

    const res = await getLatestHandler(
      new Request(
        `http://localhost:3000/api/v1/chambers/${chamberCode}/latest`,
        { method: "GET", headers: { Cookie: adminCookie } },
      ),
      { params: Promise.resolve({ chamberId: chamberCode }) },
    );
    assert.strictEqual(res.status, 200);

    const values = (await res.json()).data.devices[0].reading.values;

    // Nilai kini tetap null + kualitas error: tidak ada angka palsu.
    assert.strictEqual(values.temperatureC.value, null);
    assert.strictEqual(values.temperatureC.quality, "SENSOR_ERROR");

    // Angka valid terakhir dari reading sebelumnya, lengkap dengan waktunya.
    assert.strictEqual(values.temperatureC.lastValid.value, 26.55);
    assert.strictEqual(values.humidityPercent.lastValid.value, 75.2);
    assert.strictEqual(values.mq137Raw.lastValid.value, 1820);
    assert.strictEqual(values.mq4Raw.lastValid.value, 910);
    assert.ok(
      typeof values.temperatureC.lastValid.measuredAt === "string" &&
        values.temperatureC.lastValid.measuredAt.length > 0,
    );
    assert.ok(
      typeof values.temperatureC.lastValid.ageSeconds === "number" &&
        values.temperatureC.lastValid.ageSeconds >= 0,
    );

    // MQ-136 belum pernah punya nilai valid, jadi tidak ada angka yang bisa dipakai.
    assert.strictEqual(values.mq136Raw.lastValid, null);

    // Hapus lagi: reading ini hanya untuk menguji /latest, sedangkan test
    // pagination berikutnya menghitung baris dalam jendela waktu yang sama.
    await prisma.sensorReading.deleteMany({ where: { id: errorReading.id } });
    readingIds.splice(readingIds.indexOf(errorReading.id), 1);
  });

  it("4. Keyset Pagination pada History: mematuhi watermark dan traversal antar halaman konsisten", async () => {
    // Buat 4 reading tambahan (total 5 known-time readings)
    const baseTime = Date.now() - 60000;
    for (let i = 3; i <= 6; i++) {
      const seq = await allocateHistorySequence();
      const r = await prisma.sensorReading.create({
        data: {
          deviceId,
          chamberId,
          assignmentId,
          messageId: `${bootId}:000000000${i}`,
          payloadSha256: `${i}`.repeat(64),
          bootId,
          sequence: BigInt(i),
          measuredAt: new Date(baseTime + i * 2000),
          receivedAt: new Date(),
          measurementTimeQuality: "SYNCED",
          historySequence: seq,
          temperatureC: 25.0 + i,
          temperatureQuality: "OK",
          humidityPercent: 70.0,
          humidityQuality: "OK",
          mq137Raw: 1000 + i,
          mq137Quality: "OK",
          mq136Raw: 1000 + i,
          mq136Quality: "OK",
          mq4Raw: 1000 + i,
          mq4Quality: "OK",
          rawPayload: {},
        },
      });
      readingIds.push(r.id);
    }

    const fromStr = new Date(baseTime - 10000).toISOString();
    const toStr = new Date().toISOString();

    // Halaman 1 (limit = 2)
    const page1Req = new Request(
      `http://localhost:3000/api/v1/chambers/${chamberCode}/history?from=${fromStr}&to=${toStr}&limit=2`,
      { method: "GET", headers: { Cookie: adminCookie } },
    );
    const page1Res = await getHistoryHandler(page1Req, {
      params: Promise.resolve({ chamberId: chamberCode }),
    });
    assert.strictEqual(page1Res.status, 200);
    const page1Body = await page1Res.json();

    assert.strictEqual(page1Body.data.length, 2);
    assert.ok(
      page1Body.meta.nextCursor,
      "Halaman 1 harus mengembalikan nextCursor",
    );
    const watermark1 = page1Body.meta.snapshotWatermark;
    assert.ok(watermark1, "Snapshot watermark harus ada");

    // Simulasikan transaksi baru yang commit SETELAH Halaman 1 dibaca (late-commit di atas watermark).
    // measuredAt tetap di dalam jendela [from, to] agar yang diuji murni efek watermark, bukan rentang.
    const lateSeq = await allocateHistorySequence();
    const lateReading = await prisma.sensorReading.create({
      data: {
        deviceId,
        chamberId,
        assignmentId,
        messageId: `${bootId}:0000000099`,
        payloadSha256: "9".repeat(64),
        bootId,
        sequence: 99n,
        measuredAt: new Date(new Date(toStr).getTime() - 500), // Waktu kini
        receivedAt: new Date(),
        measurementTimeQuality: "SYNCED",
        historySequence: lateSeq, // Sequence di atas watermark
        temperatureC: 30.0,
        temperatureQuality: "OK",
        humidityPercent: 80.0,
        humidityQuality: "OK",
        mq137Raw: 2000,
        mq137Quality: "OK",
        mq136Raw: 2000,
        mq136Quality: "OK",
        mq4Raw: 2000,
        mq4Quality: "OK",
        rawPayload: {},
      },
    });
    readingIds.push(lateReading.id);

    // Halaman 2 menggunakan cursor Halaman 1
    const page2Req = new Request(
      `http://localhost:3000/api/v1/chambers/${chamberCode}/history?from=${fromStr}&to=${toStr}&limit=2&cursor=${page1Body.meta.nextCursor}`,
      { method: "GET", headers: { Cookie: adminCookie } },
    );
    const page2Res = await getHistoryHandler(page2Req, {
      params: Promise.resolve({ chamberId: chamberCode }),
    });
    assert.strictEqual(page2Res.status, 200);
    const page2Body = await page2Res.json();

    assert.strictEqual(page2Body.data.length, 2);
    assert.ok(page2Body.meta.nextCursor);

    // Pastikan late-commit reading TIDAK muncul di tengah traversal pagination
    const allRetrievedIds = [
      ...page1Body.data.map((r: { id: string }) => r.id),
      ...page2Body.data.map((r: { id: string }) => r.id),
    ];
    assert.ok(
      !allRetrievedIds.includes(lateReading.id),
      "Data di atas snapshot watermark tidak boleh bocor ke traversal",
    );

    // ...tetapi dihitung sebagai antrean di atas watermark agar UI bisa menjelaskannya.
    assert.ok(
      page2Body.meta.aboveWatermarkCount >= 1,
      "Baris di atas watermark wajib terhitung, bukan hilang diam-diam",
    );

    const replayReq = new Request(
      `http://localhost:3000/api/v1/chambers/${chamberCode}/history?from=${fromStr}&to=${toStr}&limit=2&snapshotWatermark=${watermark1}`,
      { headers: { Cookie: adminCookie } },
    );
    const replay = await getHistoryHandler(replayReq, {
      params: Promise.resolve({ chamberId: chamberCode }),
    });
    assert.strictEqual(replay.status, 200);
    assert.deepStrictEqual(
      (await replay.json()).data.map((r: { id: string }) => r.id),
      page1Body.data.map((r: { id: string }) => r.id),
    );

    // Halaman 3 (sisa reading)
    const page3Req = new Request(
      `http://localhost:3000/api/v1/chambers/${chamberCode}/history?from=${fromStr}&to=${toStr}&limit=2&cursor=${page2Body.meta.nextCursor}`,
      { method: "GET", headers: { Cookie: adminCookie } },
    );
    const page3Res = await getHistoryHandler(page3Req, {
      params: Promise.resolve({ chamberId: chamberCode }),
    });
    const page3Body = await page3Res.json();
    assert.strictEqual(page3Body.data.length, 1);
    assert.strictEqual(
      page3Body.meta.nextCursor,
      null,
      "Halaman terakhir harus mengembalikan nextCursor null",
    );
  });

  it("4b. Riwayat menerima rentang jauh ke belakang, >31 hari (butir 10)", async () => {
    const fromStr = new Date(
      Date.now() - 180 * 24 * 60 * 60 * 1000,
    ).toISOString(); // 6 bulan lalu
    const toStr = new Date().toISOString();
    const req = new Request(
      `http://localhost:3000/api/v1/chambers/${chamberCode}/history?from=${fromStr}&to=${toStr}&limit=2`,
      { method: "GET", headers: { Cookie: adminCookie } },
    );
    const res = await getHistoryHandler(req, {
      params: Promise.resolve({ chamberId: chamberCode }),
    });
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.ok(
      body.data.length >= 1,
      "Baris lama harus terbaca dengan rentang 6 bulan",
    );
  });

  it("4b-2. Batas rentang dinamis satu tahun kalender: diterima, melebihi 422 (butir 10)", async () => {
    const to = new Date();
    const oneYearBack = new Date(to.getTime());
    oneYearBack.setUTCFullYear(oneYearBack.getUTCFullYear() - 1); // batas kalender dinamis, kabisat aman

    // Tepat satu tahun kalender: diterima (boundary equality).
    const ok = await getHistoryHandler(
      new Request(
        `http://localhost:3000/api/v1/chambers/${chamberCode}/history?from=${oneYearBack.toISOString()}&to=${to.toISOString()}&limit=2`,
        { method: "GET", headers: { Cookie: adminCookie } },
      ),
      { params: Promise.resolve({ chamberId: chamberCode }) },
    );
    assert.strictEqual(ok.status, 200);

    // Dua tahun kalender: melewati batas dinamis → 422.
    const twoYearsBack = new Date(oneYearBack.getTime());
    twoYearsBack.setUTCFullYear(twoYearsBack.getUTCFullYear() - 1);
    const tooFar = await getHistoryHandler(
      new Request(
        `http://localhost:3000/api/v1/chambers/${chamberCode}/history?from=${twoYearsBack.toISOString()}&to=${to.toISOString()}&limit=2`,
        { method: "GET", headers: { Cookie: adminCookie } },
      ),
      { params: Promise.resolve({ chamberId: chamberCode }) },
    );
    assert.strictEqual(tooFar.status, 422);
  });

  describe("4c. Mode halaman bernomor (page) dengan sortir", () => {
    // Jendela tersendiri di masa lalu agar tidak bercampur dengan baris lain.
    const base = Date.parse("2025-03-01T00:00:00.000Z");
    const window = {
      from: new Date(base).toISOString(),
      to: new Date(base + 60_000).toISOString(),
    };
    // Urutan waktu = urutan array; satu mq137 null, mq4 sama di semua baris.
    const mq137 = [30, 10, null, 50, 20];
    const ids: string[] = [];

    const insert = async (offsetMs: number, value: number | null) => {
      const seq = await allocateHistorySequence();
      const reading = await prisma.sensorReading.create({
        data: {
          deviceId,
          chamberId,
          assignmentId,
          messageId: `page-${seq}`,
          payloadSha256: "f".repeat(64),
          bootId,
          sequence: seq,
          historySequence: seq,
          measuredAt: new Date(base + offsetMs),
          receivedAt: new Date(base + offsetMs),
          measurementTimeQuality: "SYNCED",
          temperatureC: 25,
          temperatureQuality: "OK",
          humidityPercent: 60,
          humidityQuality: "OK",
          mq137Raw: value,
          mq137Quality: value === null ? "SENSOR_ERROR" : "OK",
          mq136Raw: 100,
          mq136Quality: "OK",
          mq4Raw: 100,
          mq4Quality: "OK",
          rawPayload: {},
        },
      });
      return reading.id;
    };

    const call = (
      handler: typeof getHistoryHandler,
      path: string,
      params: Record<string, string>,
    ) =>
      handler(
        new Request(
          `http://localhost:3000/api/v1/chambers/${chamberCode}/${path}?${new URLSearchParams({ ...window, ...params })}`,
          { headers: { Cookie: adminCookie } },
        ),
        { params: Promise.resolve({ chamberId: chamberCode }) },
      );
    const getPage = async (params: Record<string, string>) => {
      const res = await call(getHistoryHandler, "history", params);
      assert.strictEqual(res.status, 200);
      return res.json();
    };
    const idsOf = (body: { data: Array<{ id: string }> }) =>
      body.data.map((r) => r.id);
    const mq137Of = (body: {
      data: Array<{ values: { mq137Raw: { value: number | null } } }>;
    }) => body.data.map((r) => r.values.mq137Raw.value);

    before(async () => {
      for (const [index, value] of mq137.entries()) {
        ids.push(await insert(index * 1000, value));
      }
    });

    it("mengembalikan peringkat sesuai halaman beserta meta", async () => {
      const body = await getPage({
        page: "2",
        limit: "2",
        sort: "mq137Raw",
        order: "asc",
      });
      assert.deepStrictEqual(mq137Of(body), [30, 50]);
      assert.deepStrictEqual(Object.keys(body.meta).sort(), [
        "aboveWatermarkCount",
        "limit",
        "page",
        "snapshotWatermark",
        "total",
      ]);
      assert.strictEqual(body.meta.page, 2);
      assert.strictEqual(body.meta.limit, 2);
      assert.strictEqual(body.meta.total, 5);
      assert.strictEqual(body.meta.aboveWatermarkCount, 0);
      assert.match(body.meta.snapshotWatermark, /^\d+$/);
    });

    it("menaruh nilai null di akhir untuk kedua arah", async () => {
      const query = { limit: "5", sort: "mq137Raw", page: "1" };
      assert.deepStrictEqual(
        mq137Of(await getPage({ ...query, order: "asc" })),
        [10, 20, 30, 50, null],
      );
      assert.deepStrictEqual(
        mq137Of(await getPage({ ...query, order: "desc" })),
        [50, 30, 20, 10, null],
      );
    });

    it("default: measuredAt desc, 25 baris; halaman di luar jangkauan kosong", async () => {
      const first = await getPage({ page: "1" });
      assert.strictEqual(first.meta.limit, 25);
      assert.deepStrictEqual(idsOf(first), [...ids].reverse());

      const beyond = await getPage({ page: "9", limit: "2" });
      assert.deepStrictEqual(beyond.data, []);
      assert.strictEqual(beyond.meta.total, 5);
    });

    it("memecah nilai seri dengan historySequence", async () => {
      const query = { page: "1", sort: "mq4Raw" };
      assert.deepStrictEqual(
        idsOf(await getPage({ ...query, order: "asc" })),
        ids,
      );
      assert.deepStrictEqual(
        idsOf(await getPage({ ...query, order: "desc" })),
        [...ids].reverse(),
      );
    });

    it("menerima semua kolom sort yang diizinkan", async () => {
      for (const sort of [
        "measuredAt",
        "mq137Raw",
        "mq136Raw",
        "mq4Raw",
        "temperatureC",
        "humidityPercent",
      ]) {
        assert.strictEqual((await getPage({ page: "1", sort })).meta.total, 5);
      }
    });

    it("menolak parameter tidak sah (422)", async () => {
      const invalid: Array<Record<string, string>> = [
        { page: "1", sort: "password" },
        { page: "1", sort: "constructor" },
        { page: "1", order: "sideways" },
        { page: "0" },
        { page: "-1" },
        { page: "1.5" },
        { page: "" },
        { page: "99999999999999999999" },
        { page: "1", limit: "501" },
        { page: "1", cursor: "abc" },
        { page: "1", snapshotWatermark: "abc" },
        { page: "1", from: "2023-01-01T00:00:00Z" },
      ];
      for (const params of invalid) {
        const res = await call(getHistoryHandler, "history", params);
        assert.strictEqual(res.status, 422, JSON.stringify(params));
      }
    });

    it("filter deviceId sama dengan mode kursor", async () => {
      for (const filter of [deviceId, deviceMqttId]) {
        const body = await getPage({ page: "1", deviceId: filter });
        assert.strictEqual(body.meta.total, 5);
      }
      const unknown = await getPage({ page: "1", deviceId: "tidak-ada" });
      assert.strictEqual(unknown.meta.total, 0);
    });

    it("total dan snapshotWatermark konsisten dengan ekspor CSV", async () => {
      const { meta } = await getPage({ page: "1" });
      const lateId = await insert(30_000, 999);
      const frozen = { snapshotWatermark: meta.snapshotWatermark };

      const replay = await getPage({ page: "1", ...frozen });
      assert.strictEqual(replay.meta.total, 5);
      assert.strictEqual(replay.meta.aboveWatermarkCount, 1);
      assert.strictEqual(replay.meta.snapshotWatermark, meta.snapshotWatermark);
      assert.ok(!idsOf(replay).includes(lateId));

      const csv = await call(getExportHandler, "export", frozen);
      assert.strictEqual(csv.status, 200);
      assert.strictEqual(csv.headers.get("x-total-count"), "5");
      await csv.text();
    });
  });

  it("5. Audit Perangkat: GET /api/v1/devices/[deviceId]/readings?quality=UNKNOWN menemukan data tak berwaktu", async () => {
    const req = new Request(
      `http://localhost:3000/api/v1/devices/${deviceMqttId}/readings?quality=UNKNOWN`,
      {
        method: "GET",
        headers: { Cookie: adminCookie },
      },
    );

    const res = await getDeviceReadingsHandler(req, {
      params: Promise.resolve({ deviceId: deviceMqttId }),
    });
    assert.strictEqual(res.status, 200);

    const body = await res.json();
    assert.ok(body.data.length >= 1);
    const found = body.data.find(
      (r: { messageId: string }) => r.messageId === `${bootId}:0000000001`,
    );
    assert.ok(
      found,
      "Data unknown-time harus dapat diaudit via riwayat perangkat",
    );
    assert.strictEqual(found.measurementTimeQuality, "UNKNOWN");
    assert.strictEqual(found.chamberId, null);
  });
});
