import assert from "node:assert";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { GET as getUpload } from "../../../src/app/uploads/[...path]/route.ts";
import { proxy } from "../../../src/proxy.ts";
import { hashPassword } from "../../../src/server/auth/password.ts";
import { buildSessionCookie, createSession } from "../../../src/server/auth/session.ts";
import { closeDb, prisma } from "../../../src/server/db/client.ts";

const tag = `uploads-auth-${Date.now()}`;
const dir = path.join(process.cwd(), "public", "uploads", tag);
const PRIVATE_CACHE = "private, max-age=86400";

describe("/uploads hanya untuk pengguna yang masuk", () => {
  let userId = "";
  let cookie = "";

  before(async () => {
    const user = await prisma.user.create({
      data: {
        email: `${tag}@esniffer.local`,
        passwordHash: await hashPassword("PasswordSecret123!"),
        role: "VIEWER",
        isActive: true,
      },
    });
    userId = user.id;
    const session = await createSession(user.id);
    cookie = buildSessionCookie(session.rawToken, session.expiresAt).split(";")[0];
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, "a.jpg"), new Uint8Array([0xff, 0xd8, 0xff, 0xd9]));
  });

  after(async () => {
    await rm(dir, { recursive: true, force: true });
    await prisma.authSession.deleteMany({ where: { userId } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await closeDb();
  });

  const request = (url: string, auth?: string) =>
    new Request(`http://localhost:3000/${url}`, auth ? { headers: { Cookie: auth } } : {});
  const route = (segments: string[], auth?: string) =>
    getUpload(request(`uploads/${segments.join("/")}`, auth), {
      params: Promise.resolve({ path: segments }),
    });

  it("route: tanpa cookie 401, VIEWER 200 dengan cache private", async () => {
    assert.strictEqual((await route([tag, "a.jpg"])).status, 401);
    const res = await route([tag, "a.jpg"], cookie);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get("Cache-Control"), PRIVATE_CACHE);
  });

  it("route: folder draf 404 walau sudah masuk", async () => {
    for (const folder of ["drafts", "DRAFTS"]) {
      assert.strictEqual((await route([folder, "x", "a.jpg"], cookie)).status, 404);
    }
  });

  it("proxy: tanpa sesi 401, dengan sesi diteruskan dengan cache private", async () => {
    const url = `uploads/${tag}/a.jpg`;
    assert.strictEqual((await proxy(request(url))).status, 401);
    assert.strictEqual((await proxy(request(url, "esniffer_session=palsu"))).status, 401);
    const res = await proxy(request(url, cookie));
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get("x-middleware-next"), "1");
    assert.strictEqual(res.headers.get("Cache-Control"), PRIVATE_CACHE);
  });

  it("proxy: folder draf 404, termasuk yang ditulis ter-encode", async () => {
    for (const url of [
      "uploads/drafts/x/a.jpg",
      "uploads/DRAFTS/x/a.jpg",
      "uploads/%64rafts/x/a.jpg",
      "uploads/drafts%2Fx%2Fa.jpg",
    ]) {
      assert.strictEqual((await proxy(request(url, cookie))).status, 404, url);
    }
  });
});
