import assert from "node:assert/strict";
import test from "node:test";
import * as wizard from "../../../../../src/features/batches/model/batch-wizard.ts";
import { createReactHarness } from "../../../../helpers/react-harness.ts";
import { i18nStub } from "../../../../helpers/i18n.ts";

type Node = { type: unknown; props: Record<string, unknown> };

function nodes(tree: unknown, out: Node[] = []): Node[] {
  if (Array.isArray(tree)) tree.forEach((child) => nodes(child, out));
  else if (tree && typeof tree === "object" && "props" in tree) {
    const node = tree as Node;
    out.push(node);
    nodes(node.props.children, out);
  }
  return out;
}

async function setup() {
  const harness = createReactHarness();
  const sent: Array<Record<string, unknown>> = [];
  const saved: unknown[] = [];
  const styles = Object.fromEntries(["BOX", "ERROR", "HINT", "INPUT", "LABEL", "SUBTITLE", "WARNING"].map((k) => [k, k]));
  const editor = harness.load<{ default: (p: object) => unknown }>(
    "src/features/batches/components/wizard/SessionObservationEditor.tsx",
    {
      "../../../../client/i18n/I18nProvider": i18nStub,
      "../../../../components/ui/controls": { BUTTON: "n", BUTTON_PRIMARY: "b" },
      "../../model/batch-wizard.ts": wizard,
      "../../../../components/ui/SuccessCheck": { __esModule: true, default: () => null },
      "./styles.ts": styles,
    },
  );
  const session = { sessionId: "s1", timepointCode: "H0", shrimpTemps: [5], shrimpTempC: 5, shrimpWeightG: 40, status: "complete" };
  const apiFetch = async (_url: string, init?: RequestInit) => {
    sent.push(JSON.parse(String(init?.body)));
    return Response.json({ data: { revisionId: "r2" } });
  };
  const ui = harness.mount(() =>
    editor.default({ session, shrimpCount: 1, locked: false, apiFetch, baseRevisionId: "r1", onSaved: (v: unknown) => saved.push(v), onConflict() {} }),
  );
  const type = (value: string) => {
    const input = nodes(ui.current).find((n) => n.type === "input")!;
    (input.props.onChange as (e: object) => void)({ target: { value } });
    ui.render();
  };
  const submit = async () => {
    const form = nodes(ui.current).find((n) => n.type === "form")!;
    (form.props.onSubmit as (e: object) => void)({ preventDefault() {} });
    await ui.flush();
    await ui.flush();
  };
  return { sent, saved, type, submit };
}

test("mengirim revisi dasar, meneruskan revisi baru, dan bisa dikembalikan sesudah disimpan", async () => {
  const h = await setup();
  h.type("6");
  await h.submit();
  assert.deepEqual(h.sent[0], { shrimpTemps: [6], baseRevisionId: "r1" });
  assert.deepEqual(h.saved, [{ revisionId: "r2", sessionId: "s1", shrimpTemps: [6], shrimpTempC: 6, shrimpWeightG: 40 }]);
  h.type("5");
  await h.submit();
  assert.deepEqual(h.sent[1]?.shrimpTemps, [5]);
});
