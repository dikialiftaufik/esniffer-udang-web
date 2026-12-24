import assert from "node:assert/strict";
import test from "node:test";
import * as controls from "../../../../../src/components/ui/controls.ts";
import * as payload from "../../../../../src/features/batches/model/batch-payload.ts";
import * as wizard from "../../../../../src/features/batches/model/batch-wizard.ts";
import * as view from "../../../../../src/features/batches/model/wizard-view.ts";
import * as wizardState from "../../../../../src/features/batches/model/wizard-state.ts";
import * as dataset from "../../../../../src/shared/dataset/dataset.ts";
import * as photoQueue from "../../../../../src/features/batches/client/photo-queue.ts";
import { i18nStub } from "../../../../helpers/i18n.ts";
import {
  createReactHarness,
  elements,
  findByType,
  textOf,
  stubComponent,
  type Element,
} from "../../../../helpers/react-harness.ts";

type Group = { files: File[]; captions: string[] };

function setup(options: { failUploads?: number; query?: string } = {}) {
  const harness = createReactHarness();
  let draftOptions: Record<string, (value: unknown) => void> = {};
  let failures = options.failUploads ?? 0;
  const requests: Array<{ url: string; body: unknown }> = [];
  const replaced: string[] = [];
  let discarded = 0;
  const apiFetch = async (url: string, init?: RequestInit) => {
    requests.push({ url, body: init?.body });
    if (url.endsWith("/photos") && failures-- > 0)
      return Response.json({ error: { message: "unggah gagal" } }, { status: 500 });
    return Response.json({ data: { batchId: "BT-1" } });
  };
  const auth = { user: { role: "ADMIN" }, isLoading: false, apiFetch };
  const DIR = "../components/wizard";
  const hook = harness.load("src/features/batches/hooks/useBatchWizard.ts", {
    "../../../shared/dataset/dataset.ts": dataset,
    "../client/batch-draft.ts": { consumeDraft: async () => {} },
    "../client/photo-queue.ts": photoQueue,
    "../model/batch-payload.ts": payload,
    "../model/batch-wizard.ts": wizard,
    "../model/wizard-state.ts": wizardState,
    "./useStageValues.ts": harness.load("src/features/batches/hooks/useStageValues.ts", {
      "../model/batch-wizard.ts": wizard,
      "../model/wizard-state.ts": wizardState,
    }),
    "./useBatchDraft.ts": {
      useBatchDraft: (given: typeof draftOptions) => {
        draftOptions = given;
        return { drafts: [], draftState: "idle", markDirty() {}, discardPhotos: () => void (discarded += 1), activeDraft: null };
      },
    },
  }, { requestAnimationFrame: () => 0 });
  const page = harness.load<{ default: () => Element }>(
    "src/features/batches/pages/NewBatchPage.tsx",
    {
      "next/link": stubComponent("Link"),
      "next/navigation": {
        useRouter: () => ({ push() {}, replace: (url: string) => replaced.push(url) }),
        useSearchParams: () => new URLSearchParams(options.query ?? ""),
      },
      "../../../client/i18n/I18nProvider": i18nStub,
      "../../../components/shell/dashboard/icons": { Icon: () => null },
      "../../../components/shell/dashboard/PageHeader": stubComponent("PageHeader"),
      "../../../components/ui/controls": controls,
      "../../auth/client/AuthProvider": { useAuth: () => auth },
      [`${DIR}/ArrivalStage`]: stubComponent("ArrivalStage"),
      [`${DIR}/DepartureStage`]: stubComponent("DepartureStage"),
      [`${DIR}/DraftPanel`]: stubComponent("DraftPanel"),
      [`${DIR}/PurchaseStage`]: stubComponent("PurchaseStage"),
      [`${DIR}/StageActions`]: stubComponent("StageActions"),
      [`${DIR}/StageLegend`]: stubComponent("StageLegend"),
      [`${DIR}/StageStepper`]: stubComponent("StageStepper", { STAGE_KEYS: ["wizard.stage.departure", "wizard.stage.purchase", "wizard.stage.arrival", "wizard.stage.roomTest", "wizard.stage.coldTest"] }),
      [`${DIR}/styles.ts`]: { CARD: "", ERROR: "", NOTE: "" },
      "../hooks/useBatchWizard.ts": hook,
      "../hooks/useWizardTesting.ts": { useWizardTesting: () => ({ groupFor: () => null }) },
      [`${DIR}/TestingStages`]: stubComponent("TestingStages"),
      "../model/wizard-view.ts": view,
      "../model/batch-wizard.ts": wizard,
    },
  ).default;
  const shell = harness.mount(page).current;
  const ui = harness.mount(() => (shell.type as (props: unknown) => Element)(shell.props));
  type StageProps = {
    values: wizardState.FormValues;
    change: (patch: object) => void;
    setCount: (value: string) => void;
    setRow: (i: number, patch: object) => void;
    photos: { initialCaptions: string[]; onChange: (g: Group) => void };
  };
  const stage = () =>
    elements(ui.current).find(
      (e) => typeof e.type === "function" && /Stage$/.test(e.type.name) && "values" in e.props,
    )!;
  const props = () => stage().props as unknown as StageProps;
  const stageName = () => (stage().type as { name: string }).name;
  const submit = async () => {
    const form = findByType(ui.current, "form")!;
    (form.props.onSubmit as (e: unknown) => void)({ preventDefault() {} });
    await ui.flush();
  };
  const act = (run: (p: StageProps) => void) => {
    run(props());
    ui.render();
  };
  return { ui, requests, replaced, discarded: () => discarded, props, stageName, submit, act, draft: () => draftOptions };
}

function fillRows(h: ReturnType<typeof setup>, count: number) {
  for (let i = 0; i < count; i += 1)
    h.act((p) => p.setRow(i, { temperature: String(i + 1), length: String(i + 11) }));
}

/** Mengisi tiga tahap sampai siap disimpan; `photo` dipasang di tahap 1. */
async function fillAll(h: ReturnType<typeof setup>, photo?: Group) {
  const day = dataset.wibDateTimeLocal(new Date()).slice(0, 10);
  h.act((p) => p.change({ departedAt: `${day}T07:00`, coolerDeparture: "1", departureLocation: "Lab", marketSource: "Pasar Ciroyom", buyerName: "Uji" }));
  if (photo) h.act((p) => p.photos.onChange(photo));
  await h.submit();
  h.act((p) => p.change({ procuredAt: `${day}T07:20`, shrimpType: "vaname", totalWeightG: "480", coolerMarket: "2" }));
  h.act((p) => p.setCount("2"));
  fillRows(h, 2);
  h.act((p) => p.setRow(1, { visual: "melanosis" }));
  await h.submit();
  h.act((p) => p.change({ arrivedAt: `${day}T07:55`, coolerLab: "3", sampleShrimpCountRoomTemp: "1", sampleShrimpCountCold: "1" }));
}

const photo = (): Group => ({
  files: [new File(["x"], "a.jpg", { type: "image/jpeg" })],
  captions: ["dipakai", "masih menunggu foto"],
});

async function toPurchase(h: ReturnType<typeof setup>) {
  h.draft().setStep(1);
  h.ui.render();
}

test("mengubah jumlah ekor 10 lewat 1 tidak membuang baris 2-10", async () => {
  const h = setup();
  await toPurchase(h);
  h.act((p) => p.setCount("10"));
  fillRows(h, 10);
  // Operator menghapus "0" lalu mengetiknya lagi, atau mengosongkan dulu.
  for (const value of ["1", "", "1", "10"]) h.act((p) => p.setCount(value));
  assert.equal(h.props().values.shrimpCount, "10");
  assert.deepEqual(h.props().values.shrimpTemperatures.slice(0, 10), ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]);
  assert.equal(h.props().values.shrimpLengths[9], "20");
});

test("menambah jumlah ekor memberi baris kosong tanpa celah", async () => {
  const h = setup();
  await toPurchase(h);
  h.act((p) => p.setCount("2"));
  fillRows(h, 2);
  h.act((p) => p.setCount("4"));
  // Array tanpa lubang: lubang menjadi null di JSON dan menggeser baris draf.
  assert.deepEqual(h.props().values.shrimpTemperatures, ["1", "2", "", ""]);
  h.act((p) => p.setRow(3, { visual: "damaged" }));
  assert.deepEqual(h.props().values.shrimpVisuals, ["", "", "", "damaged"]);
});

test("caption draf yang dipulihkan diteruskan ke pemilih foto tiap tahap", () => {
  const h = setup();
  h.draft().setDeparturePhotos({ files: [], captions: ["muat"] });
  h.draft().setBatchPhotos({ files: [], captions: ["kondisi awal"] });
  h.draft().setGroupPhotos({ files: [], captions: ["pengelompokan"] });
  const seen: string[][] = [];
  for (const step of [0, 1, 2]) {
    h.draft().setStep(step);
    h.ui.render();
    seen.push(h.props().photos.initialCaptions);
  }
  assert.deepEqual(seen, [["muat"], ["kondisi awal"], ["pengelompokan"]]);
});

test("draf tahap ke-3 membuka tahap kedatangan", () => {
  const h = setup();
  h.draft().setStep(2);
  h.ui.render();
  assert.equal(h.stageName(), "ArrivalStage");
});

test("tahap tidak maju bila belum lengkap", async () => {
  const h = setup();
  await h.submit();
  assert.equal(h.stageName(), "DepartureStage");
  assert.equal(h.requests.length, 0);
});

test("simpan mengirim field baru, satu baris per udang, dan caption sebanyak foto", async () => {
  const h = setup();
  await fillAll(h, photo());
  await h.submit();
  const post = JSON.parse(String(h.requests.find((r) => r.url === "/api/v1/batches")!.body));
  assert.equal(post.departureLocation, "Lab");
  assert.equal(post.buyerName, "Uji");
  assert.equal(post.buyerEmail, null);
  assert.equal(post.marketSource, "Pasar Ciroyom");
  assert.equal(post.initialTempC, 1.5);
  assert.deepEqual(post.shrimpMeasurements, [
    { no: 1, tempC: 1, lengthCm: 11, visualCheck: "normal" },
    { no: 2, tempC: 2, lengthCm: 12, visualCheck: "melanosis" },
  ]);
  assert.equal(post.grouping.sampleShrimpCountCold, 1);
  const upload = h.requests.find((r) => r.url.endsWith("/photos"))!;
  assert.deepEqual(JSON.parse(String((upload.body as FormData).get("captions"))), ["dipakai"]);
  assert.deepEqual(h.replaced, ["/batches/new?batch=BT-1"]);
});

test("unggah gagal lalu dicoba lagi tidak membuat batch kedua", async () => {
  const h = setup({ failUploads: 1 });
  await fillAll(h, photo());
  await h.submit();
  assert.match(textOf(h.ui.current), /unggah gagal/);
  assert.deepEqual(h.replaced, []);
  // Unggah belum selesai: salinan foto di draf tidak boleh dibuang dulu.
  assert.equal(h.discarded(), 0);
  await h.submit();
  assert.equal(h.discarded(), 1);
  assert.equal(h.requests.filter((r) => r.url === "/api/v1/batches").length, 1);
  assert.equal(h.requests.filter((r) => r.url.endsWith("/photos")).length, 2);
  assert.deepEqual(h.replaced, ["/batches/new?batch=BT-1"]);
});

test("?batch= membuka tahap 4 dan mengunci tahap 1-3", () => {
  const h = setup({ query: "batch=BT-9" });
  assert.equal(findByType(h.ui.current, "TestingStages")!.props.step, 3);
  assert.ok(!findByType(h.ui.current, "form"));
  const locked = findByType(h.ui.current, "StageStepper")!.props.locked as (i: number) => boolean;
  assert.deepEqual([0, 1, 2, 3, 4].map(locked), [true, true, true, false, false]);
});
