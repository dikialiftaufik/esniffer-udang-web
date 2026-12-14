import assert from "node:assert/strict";
import test from "node:test";
import { createReactHarness, elements, textOf } from "../../../../helpers/react-harness.ts";

interface Group {
  storageCondition: string;
  endedAtUtc: string | null;
}

function mount(groups: Group[], extra: Record<string, unknown> = {}) {
  const harness = createReactHarness();
  const { default: Dialog } = harness.load<{ default: (props: object) => unknown }>(
    "src/features/batches/components/EndTestingDialog.tsx",
    {},
  );
  const confirmed: string[] = [];
  const instance = harness.mount(() =>
    Dialog({
      groups,
      busy: false,
      error: null,
      onConfirm: (scope: string) => confirmed.push(scope),
      onCancel: () => {},
      ...extra,
    }),
  );
  const radio = (value: string) =>
    elements(instance.current).find((e) => e.type === "input" && e.props.value === value)!;
  const confirm = () =>
    elements(instance.current).find(
      (e) => e.type === "button" && textOf(e) === "Akhiri pengujian",
    )!;
  return { instance, radio, confirm, confirmed };
}

const open = [
  { storageCondition: "room_temp", endedAtUtc: null },
  { storageCondition: "cold", endedAtUtc: null },
];

test("tombol konfirmasi mati sebelum ada pilihan; pilihan suhu dingin mengirim cold", () => {
  const d = mount(open);
  assert.equal(d.confirm().props.disabled, true);
  (d.radio("cold").props.onChange as () => void)();
  d.instance.render();
  assert.equal(d.confirm().props.disabled, false);
  (d.confirm().props.onClick as () => void)();
  assert.deepEqual(d.confirmed, ["cold"]);
});

test("pilihan yang sudah diakhiri nonaktif; keduanya tetap bisa selama ada sisanya", () => {
  const d = mount([{ storageCondition: "room_temp", endedAtUtc: "2026-12-01T00:00:00.000Z" }, open[1]]);
  assert.equal(d.radio("room").props.disabled, true);
  assert.equal(d.radio("cold").props.disabled, false);
  assert.equal(d.radio("all").props.disabled, false);
});

test("menampilkan peringatan permanen dan pesan galat server", () => {
  const d = mount(open, { error: "Selesaikan tahap yang masih berjalan" });
  const text = textOf(d.instance.current);
  assert.match(text, /tidak bisa dibatalkan/);
  assert.match(text, /Selesaikan tahap yang masih berjalan/);
});
