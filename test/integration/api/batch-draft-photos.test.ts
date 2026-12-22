import assert from "node:assert";
import { existsSync } from "node:fs";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import {
  DELETE as deletePhoto,
  GET as getPhoto,
} from "../../../src/app/api/v1/batch-drafts/[draftId]/photos/[photoId]/route.ts";
import { POST as addPhoto } from "../../../src/app/api/v1/batch-drafts/[draftId]/photos/route.ts";
import { DELETE as discardDraft } from "../../../src/app/api/v1/batch-drafts/[draftId]/route.ts";
import { POST as createDraft } from "../../../src/app/api/v1/batch-drafts/route.ts";
import { GET as publicUpload } from "../../../src/app/uploads/[...path]/route.ts";
import { hashPassword } from "../../../src/server/auth/password.ts";
import { buildSessionCookie, createSession } from "../../../src/server/auth/session.ts";
import { closeDb, prisma } from "../../../src/server/db/client.ts";

/** Berkas foto draf hidup bersama drafnya: hanya pemilik yang bisa membaca dan menghapus. */

const tag = `draft-photo-${Date.now()}`;
const base = "http://localhost:3000/api/v1/batch-drafts";
const BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

function request(url: string, cookie: string, init: RequestInit = {}): Request {
  const headers = new Headers(init.headers);
  headers.set("Origin", "http://localhost:3000");
  headers.set("Host", "localhost:3000");
  headers.set("Cookie", cookie);
  return new Request(url, { ...init, headers });
}

describe("Foto draf tersimpan di server", () => {
  const userIds: string[] = [];
  let owner = "";
  let other = "";
  let draftId = "";

  before(async () => {
    const passwordHash = await hashPassword("PasswordSecret123!");
    for (const name of ["owner", "other"]) {
      const user = await prisma.user.create({
        data: { email: `${tag}-${name}@esniffer.local`, passwordHash, role: "ADMIN", isActive: true },
      });
      userIds.push(user.id);
      const session = await createSession(user.id);
      const cookie = buildSessionCookie(session.rawToken, session.expiresAt).split(";")[0];
      if (name === "owner") owner = cookie;
      else other = cookie;
    }
    const res = await createDraft(
      request(base, owner, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payload: { marketSource: "Pasar Foto" }, step: 0 }),
      }),
    );
    draftId = (await res.json()).data.id;
  });

  after(async () => {
    await prisma.batchDraft.deleteMany({ where: { ownerId: { in: userIds } } });
    await prisma.authSession.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await closeDb();
  });

  const upload = (cookie: string, file: File) => {
    const form = new FormData();
    form.append("photo", file);
    return addPhoto(request(`${base}/${draftId}/photos`, cookie, { method: "POST", body: form }), {
      params: Promise.resolve({ draftId }),
    });
  };
  const jpg = () => new File([BYTES], "tampak atas.jpg", { type: "image/jpeg" });
  const ctx = (photoId: string) => ({ params: Promise.resolve({ draftId, photoId }) });
  const read = (cookie: string, photoId: string) =>
    getPhoto(request(`${base}/${draftId}/photos/${photoId}`, cookie), ctx(photoId));
  const remove = (cookie: string, photoId: string) =>
    deletePhoto(request(`${base}/${draftId}/photos/${photoId}`, cookie, { method: "DELETE" }), ctx(photoId));
  const onDisk = async (photoId: string) => {
    const row = await prisma.batchDraftPhoto.findUnique({ where: { id: photoId } });
    return row ? path.join(process.cwd(), "public", row.url) : null;
  };

  it("1. foto diunggah lalu dibaca kembali utuh beserta namanya", async () => {
    const res = await upload(owner, jpg());
    assert.strictEqual(res.status, 201);
    const photo = (await res.json()).data;
    assert.strictEqual(photo.name, "tampak atas.jpg");

    const got = await read(owner, photo.id);
    assert.strictEqual(got.status, 200);
    assert.strictEqual(got.headers.get("Content-Type"), "image/jpeg");
    assert.deepEqual(new Uint8Array(await got.arrayBuffer()), BYTES);
  });

  it("2. akun lain tidak bisa mengunggah, membaca, atau menghapus", async () => {
    const id = (await (await upload(owner, jpg())).json()).data.id;
    assert.strictEqual((await upload(other, jpg())).status, 404);
    assert.strictEqual((await read(other, id)).status, 404);
    assert.strictEqual((await remove(other, id)).status, 404);
  });

  it("3. berkas bukan JPG/PNG ditolak 422", async () => {
    const res = await upload(owner, new File(["x"], "a.txt", { type: "text/plain" }));
    assert.strictEqual(res.status, 422);
  });

  it("4. foto draf tidak bisa dibaca lewat /uploads yang tanpa login", async () => {
    const id = (await (await upload(owner, jpg())).json()).data.id;
    const file = (await onDisk(id))!;
    const segments = path.relative(path.join(process.cwd(), "public", "uploads"), file).split(path.sep);
    const res = await publicUpload(new Request("http://localhost:3000/"), {
      params: Promise.resolve({ path: segments }),
    });
    assert.strictEqual(res.status, 404);
  });

  it("5. menghapus foto membuang baris dan berkasnya", async () => {
    const id = (await (await upload(owner, jpg())).json()).data.id;
    const file = (await onDisk(id))!;
    assert.ok(existsSync(file));
    assert.strictEqual((await remove(owner, id)).status, 200);
    assert.ok(!existsSync(file));
    assert.strictEqual(await onDisk(id), null);
  });

  it("6. menghapus draf ikut membuang semua fotonya; unggahan susulan ditolak 409", async () => {
    const id = (await (await upload(owner, jpg())).json()).data.id;
    const file = (await onDisk(id))!;
    await discardDraft(request(`${base}/${draftId}`, owner, { method: "DELETE" }), {
      params: Promise.resolve({ draftId }),
    });
    assert.ok(!existsSync(file));
    assert.strictEqual(await prisma.batchDraftPhoto.count({ where: { draftId } }), 0);
    assert.strictEqual((await upload(owner, jpg())).status, 409);
  });
});
