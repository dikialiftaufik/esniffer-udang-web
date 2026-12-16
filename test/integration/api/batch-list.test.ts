import assert from "node:assert";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { GET as listBatches } from "../../../src/app/api/v1/batches/route.ts";
import { hashPassword } from "../../../src/server/auth/password.ts";
import { buildSessionCookie, createSession } from "../../../src/server/auth/session.ts";
import { closeDb, prisma } from "../../../src/server/db/client.ts";

const runId = randomUUID().slice(0, 8);
const PREFIX = "BT-20990606";
type Status = "OPEN" | "COMPLETE" | "INCOMPLETE" | "LOCKED";
interface Stage { done: number; total: number; percent: number; openStage: number | null; complete: boolean }
interface Item { batchId: string; marketSource: string; sourceType: string; status: string; room: Stage; cold: Stage }

describe("HTTP API v1: daftar kelompok berhalaman", () => {
  let cookie = "";
  let userId = "";
  let sequence = 0;

  const get = async (query: Record<string, string>) => {
    const params = new URLSearchParams({ page: "1", from: "2099-06-01", to: "2099-06-30", ...query });
    const res = await listBatches(
      new Request(`http://localhost:3000/api/v1/batches?${params}`, { headers: { Cookie: cookie } }),
      { params: Promise.resolve({} as never) },
    );
    return { status: res.status, body: await res.json() };
  };

  const items = async (query: Record<string, string>): Promise<Item[]> => {
    const res = await get(query);
    assert.strictEqual(res.status, 200, JSON.stringify(res.body));
    return res.body.data;
  };

  /** Satu item berdasarkan nama lokasi (unik per fixture). */
  const one = async (market: string) => {
    const [item, ...rest] = await items({ q: market });
    assert.ok(item && rest.length === 0, `tepat satu hasil untuk ${market}`);
    return item;
  };

  interface GroupSpec { sessions?: Status[]; ended?: boolean }
  const make = async (
    marketSource: string,
    spec: { room?: GroupSpec; cold?: GroupSpec; locked?: boolean; at?: string } = {},
  ) => {
    const batchId = `${PREFIX}-${String(++sequence).padStart(2, "0")}`;
    const at = new Date(spec.at ?? "2099-06-06T01:00:00Z");
    await prisma.collectionBatch.create({
      data: {
        batchId, marketSource, procuredAtUtc: at, arrivedAtUtc: new Date(at.getTime() + 3_600_000),
        shrimpCount: 12, sizeGrade: 30, totalWeightG: 400, initialCondition: "DEAD",
        initialTempC: 8, coolerTempMarketC: 1, coolerTempLabC: 3, operatorId: userId,
        lockedAt: spec.locked ? at : null,
      },
    });
    for (const [key, suffix, storageCondition] of [["room", "SR", "ROOM_TEMP"], ["cold", "SD", "COLD"]] as const) {
      const group = spec[key];
      if (!group) continue;
      const groupId = `${batchId}-${suffix}`;
      await prisma.sampleGroup.create({
        data: {
          groupId, batchId, storageCondition, targetTempC: suffix === "SR" ? 25 : 4,
          visualCheck: "NORMAL", sampleShrimpCount: 3,
          endedAtUtc: group.ended ? at : null,
        },
      });
      await prisma.measurementSession.createMany({
        data: (group.sessions ?? []).map((status, i) => ({
          sessionId: `SES-${batchId.slice(3)}-H${i * 6}-${suffix}`,
          groupId, batchId, timepointCode: `H${i * 6}`, elapsedHours: i * 6,
          startedAtUtc: new Date(at.getTime() + i * 3_600_000), status,
        })),
      });
    }
  };

  const done = (n: number): Status[] => Array.from({ length: n }, () => "COMPLETE");

  before(async () => {
    const user = await prisma.user.create({
      data: {
        email: `list-${runId}@esniffer.local`,
        passwordHash: await hashPassword("AdminPass123!"),
        role: "VIEWER", isActive: true,
      },
    });
    userId = user.id;
    const s = await createSession(user.id);
    cookie = buildSessionCookie(s.rawToken, s.expiresAt).split(";")[0];

    await make("Uji Delapan", { room: { sessions: done(8) }, cold: {} });
    await make("Uji Diakhiri", { room: { sessions: done(8), ended: true }, cold: {} });
    await make("Uji Berjalan", { room: {}, cold: { sessions: [...done(7), "OPEN"] } });
    await make("Uji Kosong", { room: { sessions: ["COMPLETE", "INCOMPLETE", "LOCKED"] }, cold: { ended: true } });
    await make("Uji Penuh", { room: { sessions: done(9) }, cold: { sessions: done(7) } });
    await make("Uji Terkunci", { room: { sessions: done(2) }, cold: {}, locked: true });
    await make("Uji TanpaGrup");
    await make("Uji 100% Asli");
    await make("Uji a_b");
    await make("Uji axb");
    await make("Uji Subuh", { at: "2099-06-08T18:00:00Z" });
    await make("Uji Duabelas", { room: { sessions: done(1) } });
  });

  after(async () => {
    const where = { batchId: { startsWith: PREFIX } };
    await prisma.measurementSession.deleteMany({ where });
    await prisma.sampleGroup.deleteMany({ where });
    await prisma.collectionBatch.deleteMany({ where });
    await prisma.authSession.deleteMany({ where: { userId } });
    await prisma.user.delete({ where: { id: userId } });
    await closeDb();
  });

  it("8 dari 9 = 88% aktif; diakhiri = 8 dari 8 = 100%", async () => {
    const active = await one("Uji Delapan");
    assert.deepStrictEqual(active.room, { done: 8, total: 9, percent: 88, openStage: null, complete: false });
    assert.strictEqual(active.status, "active");
    const ended = await one("Uji Diakhiri");
    assert.deepStrictEqual(ended.room, { done: 8, total: 8, percent: 100, openStage: null, complete: true });
    assert.strictEqual(ended.status, "active", "suhu dingin belum selesai");
  });

  it("tahap ke-8 yang berjalan memperbesar pembagi dan menahan 100%", async () => {
    const item = await one("Uji Berjalan");
    assert.deepStrictEqual(item.cold, { done: 7, total: 8, percent: 87, openStage: 8, complete: false });
  });

  it("INCOMPLETE tidak dihitung; diakhiri tanpa tahap tetap selesai", async () => {
    const item = await one("Uji Kosong");
    assert.deepStrictEqual(item.room, { done: 2, total: 9, percent: 22, openStage: null, complete: false });
    assert.deepStrictEqual(item.cold, { done: 0, total: 7, percent: 0, openStage: null, complete: true });
  });

  it("selesai tanpa kunci batch; batch terkunci dianggap selesai; tanpa grup tetap tampil", async () => {
    assert.strictEqual((await one("Uji Penuh")).status, "done");
    const locked = await one("Uji Terkunci");
    assert.strictEqual(locked.status, "done");
    assert.strictEqual(locked.room.percent, 100);
    const bare = await one("Uji TanpaGrup");
    assert.deepStrictEqual(bare.room, { done: 0, total: 9, percent: 0, openStage: null, complete: false });
    assert.deepStrictEqual(bare.cold, { done: 0, total: 7, percent: 0, openStage: null, complete: false });
  });

  it("pencarian tanpa beda huruf besar; % dan _ dicari sebagai teks", async () => {
    assert.strictEqual((await items({ q: "uJi dElApAn" })).length, 1);
    assert.deepStrictEqual((await items({ q: "%" })).map((i) => i.marketSource), ["Uji 100% Asli"]);
    assert.deepStrictEqual((await items({ q: "a_b" })).map((i) => i.marketSource), ["Uji a_b"]);
    assert.strictEqual((await items({ q: "\\" })).length, 0);
  });

  it("nama lokasi dicari beserta jenis sumbernya, tanpa awalan ganda", async () => {
    const [item] = await items({ q: "pasar uji delapan" });
    assert.strictEqual(item.marketSource, "Uji Delapan");
    assert.strictEqual(item.sourceType, "market");
    assert.strictEqual((await items({ q: "pasar pasar" })).length, 0);
  });

  it("filter tanggal memakai hari WIB, inklusif", async () => {
    const day = await items({ from: "2099-06-09", to: "2099-06-09" });
    assert.deepStrictEqual(day.map((i) => i.marketSource), ["Uji Subuh"]);
  });

  it("jumlah tab mengikuti pencarian dan tanggal, bukan status", async () => {
    const res = await get({ status: "done" });
    assert.deepStrictEqual(res.body.meta.counts, { all: 12, active: 10, done: 2 });
    assert.strictEqual(res.body.meta.total, 2);
    assert.deepStrictEqual((await get({ q: "Penuh" })).body.meta.counts, { all: 1, active: 0, done: 1 });
  });

  it("urut progress benar lintas halaman; halaman di luar batas kosong dengan total benar", async () => {
    const first = await items({ sort: "roomProgress", order: "asc", pageSize: "10" });
    const second = await items({ sort: "roomProgress", order: "asc", pageSize: "10", page: "2" });
    const percents = [...first, ...second].map((i) => i.room.percent);
    assert.strictEqual(percents.length, 12);
    assert.deepStrictEqual(percents, [...percents].sort((a, b) => a - b));
    const beyond = await get({ page: "99" });
    assert.deepStrictEqual(beyond.body.data, []);
    assert.strictEqual(beyond.body.meta.total, 12);
  });

  it("urutan awal: aktif dulu lalu tanggal terbaru", async () => {
    const list = await items({ pageSize: "25" });
    assert.strictEqual(list[0].marketSource, "Uji Subuh");
    assert.deepStrictEqual(list.slice(-2).map((i) => i.status), ["done", "done"]);
    const byName = await items({ sort: "location", order: "asc", pageSize: "25" });
    assert.strictEqual(byName[0].marketSource, "Uji 100% Asli");
  });

  it("parameter tidak sah ditolak 422", async () => {
    const bad: Record<string, string>[] = [
      { status: "x" }, { sort: "x" }, { order: "x" }, { pageSize: "7" }, { page: "0" },
      { from: "9-9-2099" }, { from: "2099-02-30" }, { from: "2099-06-10", to: "2099-06-09" },
      { q: "a".repeat(101) },
    ];
    for (const query of bad) assert.strictEqual((await get(query)).status, 422, JSON.stringify(query));
  });
});
