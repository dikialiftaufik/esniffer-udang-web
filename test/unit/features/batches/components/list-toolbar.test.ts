import assert from "node:assert/strict";
import test from "node:test";
import { createReactHarness, elements } from "../../../../helpers/react-harness.ts";
import * as model from "../../../../../src/features/batches/client/batch-list.ts";

function mount() {
  const harness = createReactHarness();
  let timers: Array<{ id: number; run: () => void }> = [];
  let nextId = 0;
  const { default: Toolbar } = harness.load<{ default: (p: object) => unknown }>(
    "src/features/batches/components/list/ListToolbar.tsx",
    {
      "../../../../client/i18n/I18nProvider": { useI18n: () => ({ t: (k: string) => k }) },
      "../../../../client/useServerNow": { useServerNow: () => 0 },
      "../../../../components/shell/dashboard/icons": { Icon: () => null },
      "../../../../components/ui/controls": { CONTROL_LABEL: "", SELECT: "" },
      "../../../../components/ui/DateRangePicker": { __esModule: true, default: () => null },
      "../../../../shared/dataset/batch-list.ts": { LIST_PAGE_SIZES: [10], MAX_SEARCH_LENGTH: 100 },
      "../../client/batch-list.ts": model,
    },
    {
      setTimeout: (run: () => void) => {
        timers.push({ id: ++nextId, run });
        return nextId;
      },
      clearTimeout: (id: number) => {
        timers = timers.filter((timer) => timer.id !== id);
      },
    },
  );
  let q = "";
  const sent: string[] = [];
  const onSet = (patch: { q: string }) => sent.push(patch.q);
  const ui = harness.mount(() => Toolbar({ state: { ...model.readListState(new URLSearchParams()), q }, onSet }));
  const input = () => elements(ui.current).find((e) => e.type === "input")!;
  return {
    sent,
    value: () => input().props.value,
    type(text: string) {
      (input().props.onChange as (e: object) => void)({ target: { value: text } });
      ui.render();
    },
    /** Jeda ketik habis. */
    elapse() {
      const due = timers;
      timers = [];
      due.forEach((timer) => timer.run());
    },
    /** URL (dan `state.q`) berubah. */
    url(next: string) {
      q = next;
      ui.render();
      ui.render();
    },
  };
}

test("huruf yang diketik selagi URL diperbarui tidak hilang", () => {
  const s = mount();
  s.type("abc");
  s.elapse();
  assert.deepEqual(s.sent, ["abc"]);
  s.type("abcd");
  s.url("abc");
  assert.equal(s.value(), "abcd");
  s.elapse();
  assert.deepEqual(s.sent, ["abc", "abcd"]);
});

test("URL berubah dari luar (Back, reset) mengisi ulang kolom", () => {
  const s = mount();
  s.type("abc");
  s.elapse();
  s.url("abc");
  s.url("");
  assert.equal(s.value(), "");
  s.url("abc");
  assert.equal(s.value(), "abc");
});
