import assert from "node:assert/strict";
import test from "node:test";
import * as wizard from "../../../../../src/features/batches/model/batch-wizard.ts";
import * as wizardState from "../../../../../src/features/batches/model/wizard-state.ts";
import * as dataset from "../../../../../src/shared/dataset/dataset.ts";
import * as shrimp from "../../../../../src/shared/dataset/shrimp.ts";
import * as wibInput from "../../../../../src/shared/time/wib-input.ts";
import {
  createReactHarness,
  elements,
  findByType,
  stubComponent,
  type Element,
} from "../../../../helpers/react-harness.ts";

type Group = { files: File[]; captions: string[] };

function setup() {
  const harness = createReactHarness();
  let draftOptions: Record<string, (value: unknown) => void> = {};
  const requests: Array<{ url: string; body: unknown }> = [];
  const apiFetch = async (url: string, init?: RequestInit) => {
    requests.push({ url, body: init?.body });
    return Response.json({ data: { batchId: "BT-1" } });
  };
  const auth = { user: { role: "ADMIN" }, isLoading: false, apiFetch };
  const page = harness.load<{ default: () => Element }>(
    "src/features/batches/pages/NewBatchPage.tsx",
    {
      "../hooks/useBatchDraft.ts": {
        useBatchDraft: (options: typeof draftOptions) => {
          draftOptions = options;
          return { drafts: [], draftState: "idle", dirty: { current: false } };
        },
      },
      "../model/wizard-state.ts": wizardState,
      "next/navigation": { useRouter: () => ({ push() {}, replace() {} }) },
      "../../../shared/dataset/dataset.ts": dataset,
      "../../../shared/dataset/shrimp.ts": shrimp,
      "../../auth/client/AuthProvider": { useAuth: () => auth },
      "../client/batch-draft.ts": {},
      "../components/ArrivalFields": stubComponent("ArrivalFields", {
        TransportDurationNote: () => null,
      }),
      "../components/BatchPhotoPicker": stubComponent("BatchPhotoPicker"),
      "../components/ShrimpMeasurementFields": stubComponent(
        "ShrimpMeasurementFields",
      ),
      "../model/batch-wizard.ts": wizard,
      "../../../shared/time/wib-input.ts": wibInput,
    },
    { requestAnimationFrame: () => 0 },
  ).default;
  const shell = harness.mount(page).current;
  const ui = harness.mount(() =>
    (shell.type as (props: unknown) => Element)(shell.props),
  );
  const measurements = () =>
    findByType(ui.current, "ShrimpMeasurementFields")!.props as {
      count: number;
      temperatures: string[];
      lengths: string[];
      onChangeRow: (i: number, patch: object) => void;
    };
  const typeCount = (...keystrokes: string[]) => {
    for (const value of keystrokes) {
      const field = elements(ui.current).find(
        (e) => e.type === "input" && e.props.id === "shrimpCount",
      )!;
      (field.props.onChange as (e: unknown) => void)({ target: { value } });
      ui.render();
    }
  };
  const pickers = () =>
    elements(ui.current).filter(
      (e) =>
        typeof e.type === "function" && e.type.name === "BatchPhotoPicker",
    );
  return {
    ui,
    requests,
    measurements,
    typeCount,
    pickers,
    draft: () => draftOptions,
  };
}

function fillRows(h: ReturnType<typeof setup>, count: number) {
  for (let i = 0; i < count; i += 1) {
    h.measurements().onChangeRow(i, {
      temperature: String(i + 1),
      length: String(i + 11),
    });
    h.ui.render();
  }
}

test("mengubah jumlah ekor 10 lewat 1 tidak membuang baris 2-10", () => {
  const h = setup();
  h.typeCount("10");
  fillRows(h, 10);
  // Operator menghapus "0" lalu mengetiknya lagi, atau mengosongkan dulu.
  h.typeCount("1", "", "1", "10");
  assert.equal(h.measurements().count, 10);
  assert.deepEqual(
    h.measurements().temperatures.slice(0, 10),
    ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"],
  );
  assert.equal(h.measurements().lengths[9], "20");
});

test("menambah jumlah ekor memberi baris kosong tanpa celah", () => {
  const h = setup();
  h.typeCount("2");
  fillRows(h, 2);
  h.typeCount("4");
  // Array tanpa lubang: lubang menjadi null di JSON dan menggeser baris draf.
  assert.deepEqual(h.measurements().temperatures, ["1", "2", "", ""]);
});

test("caption draf yang dipulihkan diteruskan ke kedua pemilih foto", () => {
  const h = setup();
  h.draft().setBatchPhotos({ files: [], captions: ["kondisi awal"] });
  h.draft().setGroupPhotos({ files: [], captions: ["pengelompokan"] });
  h.ui.render();
  assert.deepEqual(
    h.pickers().map((p) => p.props.initialCaptions),
    [["kondisi awal"], ["pengelompokan"]],
  );
});

test("unggah hanya mengirim caption sebanyak foto yang dipilih ulang", async () => {
  const h = setup();
  const autofill = elements(h.ui.current).find(
    (e) =>
      e.type === "button" &&
      JSON.stringify(e.props.children).includes("Isi otomatis"),
  )!;
  (autofill.props.onClick as () => void)();
  h.ui.render();
  const group: Group = {
    files: [new File(["x"], "a.jpg", { type: "image/jpeg" })],
    captions: ["dipakai", "masih menunggu foto"],
  };
  (h.pickers()[0].props.onChange as (g: Group) => void)(group);
  h.ui.render();
  const submitForm = () => {
    const form = findByType(h.ui.current, "form")!;
    (form.props.onSubmit as (e: unknown) => void)({ preventDefault() {} });
  };
  // Langkah 3 baru mengirim; langsung ke sana lewat submit bertahap.
  for (let i = 0; i < 3; i += 1) {
    submitForm();
    await h.ui.flush();
  }
  const upload = h.requests.find((r) => r.url.endsWith("/photos"));
  assert.ok(upload, "foto harus diunggah");
  assert.deepEqual(
    JSON.parse(String((upload.body as FormData).get("captions"))),
    ["dipakai"],
  );
});
