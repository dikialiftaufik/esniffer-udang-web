import assert from "node:assert/strict";
import test from "node:test";
import * as detailView from "../../../../../src/features/batches/model/detail-view.ts";
import * as wizardTesting from "../../../../../src/features/batches/model/wizard-testing.ts";
import * as dataset from "../../../../../src/shared/dataset/dataset.ts";
import { createReactHarness } from "../../../../helpers/react-harness.ts";

type Form = ReturnType<typeof wizardTesting.newTestForm>;
type Capture = {
  stage: number;
  form: Form | null;
  change: (patch: (form: Form) => Partial<Form>) => void;
  setTimepointCode: (code: string) => void;
  submit: () => Promise<string>;
  check: () => Promise<void>;
  saved: boolean;
  dirty: boolean;
};

/** Hook asli dengan pengganti `useWizardTesting` yang menyimpan isian seperti aslinya. */
function mount(sessions: object[], mode: "live" | "time_range" = "time_range", result: true | "photos" = true) {
  const harness = createReactHarness();
  const forms: Record<string, Form> = {};
  const sent: Array<{ timepointCode: string; chamberId?: string }> = [];
  const visited: string[] = [];
  const checked: string[] = [];
  const group = { groupId: "g1", storageCondition: "room_temp", sampleShrimpCount: 2, chamberId: "c1", sessions };
  const { useStageCapture } = harness.load<{ useStageCapture: (...args: unknown[]) => Capture }>(
    "src/features/batches/hooks/useStageCapture.ts",
    {
      "../../../shared/dataset/dataset.ts": dataset,
      "../client/result-flash.ts": { setResultFlash() {} },
      "../model/detail-view.ts": detailView,
      "../model/wizard-testing.ts": wizardTesting,
      "./useWizardTesting.ts": {
        useWizardTesting: (_a: unknown, _u: unknown, _b: unknown, options: { stageFor: (g: object) => number }) => {
          const formFor = () => forms.g1 ?? wizardTesting.newTestForm(group as never, options.stageFor(group));
          return {
            chambers: [],
            groupFor: () => group,
            formFor,
            changeForm: (_: object, patch: (form: Form) => Partial<Form>) => {
              forms.g1 = { ...formFor(), ...patch(formFor()) };
            },
            prepFor: () => ({ sessionEnabled: false }),
            checkData: async (_: object, _chamber: string, start: string) => void checked.push(start),
            save: async (form: { timepointCode: string; chamberId?: string }) => {
              sent.push(form);
              return result;
            },
            formError: null,
          };
        },
      },
    },
  );
  const hook = harness.mount(() =>
    useStageCapture(null, { role: "ADMIN" }, "BT-1", "sr", { mode, navigate: (url: string) => visited.push(url) }),
  );
  return { hook, sent, visited, group, checked };
}

const h0 = { sessionId: "s1", timepointCode: "H0", elapsedHours: 0, status: "complete" };

test("caption memakai jumlah tahap + 1 dan suntingan tidak ditimpa saat data dimuat ulang", () => {
  const h = mount([h0]);
  assert.equal(h.hook.current.stage, 2);
  assert.equal(h.hook.current.form!.slots[0].caption, "suhu-udang1-tahap2-sr");
  h.hook.current.change((f) => ({ slots: f.slots.map((s, i) => (i === 0 ? { ...s, caption: "punyaku" } : s)) }));
  h.group.sessions = [h0, { ...h0, sessionId: "s2", timepointCode: "H6" }];
  assert.equal(h.hook.render().form!.slots[0].caption, "punyaku");
});

test("grup yang sudah punya H0 menyimpan H6", async () => {
  const h = mount([h0]);
  assert.equal(await h.hook.current.submit(), "saved");
  assert.equal(h.sent[0].timepointCode, "H6");
  assert.equal(h.sent[0].chamberId, "c1");
});

test("timepoint yang sudah terpakai tidak dikirim", async () => {
  const h = mount([h0]);
  h.hook.current.setTimepointCode("H0");
  assert.equal(await h.hook.render().submit(), "failed");
  assert.equal(h.sent.length, 0);
});

test("rekam langsung tanpa kalibrasi terkunci; tidak mengirim apa pun", async () => {
  const h = mount([], "live");
  assert.equal(await h.hook.current.submit(), "locked");
  assert.equal(h.sent.length, 0);
  assert.deepEqual(h.visited, []);
});

test("periksa data memakai waktu mulai bawaan yang tampil", async () => {
  const h = mount([]);
  await h.hook.current.check();
  assert.ok(h.checked[0]);
  assert.equal(h.checked[0], h.hook.current.form!.startTimeWib);
});

test("foto gagal: sesi sudah tercipta, isian dianggap tersimpan", async () => {
  const h = mount([], "time_range", "photos");
  assert.equal(await h.hook.current.submit(), "failed");
  assert.equal(h.hook.render().saved, true);
  assert.equal(h.hook.current.dirty, false);
});
