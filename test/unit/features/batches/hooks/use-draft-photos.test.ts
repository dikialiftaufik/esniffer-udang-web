import assert from "node:assert/strict";
import test from "node:test";
import { createReactHarness } from "../../../../helpers/react-harness.ts";

type Api = {
  revision: number;
  idsFor: (files: File[]) => string[];
  restore: (draftId: string, ids: string[]) => Promise<Map<string, File>>;
  adopt: (draftId: string, loaded: Map<string, File>) => void;
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const file = (name: string) => new File(["x"], name, { type: "image/jpeg" });

function setup() {
  const harness = createReactHarness();
  const calls: string[] = [];
  let next = 0;
  const { useDraftPhotos } = harness.load<{ useDraftPhotos: (options: unknown) => Api }>(
    "src/features/batches/hooks/useDraftPhotos.ts",
    {
      "../client/draft-photos.ts": {
        uploadDraftPhoto: async (_: unknown, draftId: string, f: File) => {
          calls.push(`upload ${draftId} ${f.name}`);
          return `id-${(next += 1)}`;
        },
        deleteDraftPhoto: async (_: unknown, draftId: string, id: string) => {
          calls.push(`delete ${draftId} ${id}`);
        },
        fetchDraftPhoto: async (_: unknown, __: string, id: string) => file(`${id}.jpg`),
      },
    },
  );
  const state = { draftId: null as string | null, files: [] as File[] };
  const ui = harness.mount(() =>
    useDraftPhotos({ apiFetch: null, ...state, paused: false, onStored() {}, onFailed() {} }),
  );
  const set = async (patch: Partial<typeof state>) => {
    Object.assign(state, patch);
    ui.render();
    await settle();
    ui.render();
  };
  return { ui: ui as unknown as { current: Api }, calls, set };
}

test("foto diunggah setelah drafnya ada, sekali saja, dan idnya sejajar berkas", async () => {
  const h = setup();
  const a = file("a.jpg");
  await h.set({ files: [a] });
  assert.deepEqual(h.calls, []);
  await h.set({ draftId: "d1" });
  await h.set({});
  assert.deepEqual(h.calls, ["upload d1 a.jpg"]);
  assert.deepEqual(h.ui.current.idsFor([a, file("b.jpg")]), ["id-1", ""]);
});

test("foto yang dibuang dari form dihapus dari server", async () => {
  const h = setup();
  await h.set({ draftId: "d1", files: [file("a.jpg")] });
  await h.set({ files: [] });
  assert.deepEqual(h.calls, ["upload d1 a.jpg", "delete d1 id-1"]);
});

test("pindah draf tidak mengunggah ulang atau menghapus foto mana pun", async () => {
  const h = setup();
  await h.set({ draftId: "d1", files: [file("a.jpg")] });
  const loaded = await h.ui.current.restore("d2", ["p9"]);
  await h.set({});
  h.ui.current.adopt("d2", loaded);
  await h.set({ draftId: "d2", files: [...loaded.values()] });
  assert.deepEqual(h.calls, ["upload d1 a.jpg"]);
  assert.deepEqual(h.ui.current.idsFor([...loaded.values()]), ["p9"]);
});
