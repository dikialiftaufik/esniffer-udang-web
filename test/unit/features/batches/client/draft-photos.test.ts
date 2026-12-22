import assert from "node:assert/strict";
import test from "node:test";
import { pairDraftPhotos } from "../../../../../src/features/batches/client/draft-photos.ts";
import { sanitizeDraftPayload } from "../../../../../src/shared/dataset/batch-draft.ts";

const file = (name: string) => new File(["x"], name, { type: "image/jpeg" });

test("caption mengikuti id fotonya, bukan urutan unduhan", () => {
  const a = file("a.jpg");
  const b = file("b.jpg");
  const paired = pairDraftPhotos(["satu", "dua"], ["id-a", "id-b"], new Map([["id-b", b], ["id-a", a]]));
  assert.deepEqual(paired, { files: [a, b], captions: ["satu", "dua"] });
});

test("caption tanpa foto pindah ke belakang sebagai caption yang menunggu", () => {
  const b = file("b.jpg");
  const paired = pairDraftPhotos(["hilang", "dua", "lama"], ["id-a", "id-b"], new Map([["id-b", b]]));
  assert.deepEqual(paired, { files: [b], captions: ["dua", "hilang", "lama"] });
});

test("draf lama tanpa id foto tetap menunggu dipilih ulang", () => {
  assert.deepEqual(pairDraftPhotos(["satu"], [], new Map()), { files: [], captions: ["satu"] });
});

test("payload draf menyimpan id foto per tahap", () => {
  const payload = sanitizeDraftPayload({
    departurePhotoIds: ["a"],
    batchPhotoIds: ["b", ""],
    groupingPhotoIds: ["c"],
  });
  assert.deepEqual(payload, { departurePhotoIds: ["a"], batchPhotoIds: ["b", ""], groupingPhotoIds: ["c"] });
});
