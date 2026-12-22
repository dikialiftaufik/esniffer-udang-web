import assert from "node:assert/strict";
import test from "node:test";
import { createReactHarness, elements, textOf } from "../../../helpers/react-harness.ts";
import * as dates from "../../../../src/client/date-range.ts";

const NOW = dates.wibMs(2026, 11, 14, 10, 0);

function mount(props: Record<string, unknown>) {
  const harness = createReactHarness();
  let isOpen = true;
  const { default: Picker } = harness.load<{ default: (p: object) => unknown }>(
    "src/components/ui/DateRangePicker.tsx",
    {
      "../../client/i18n/I18nProvider": { useI18n: () => ({ t: (k: string) => k, locale: "id" }) },
      "../shell/dashboard/icons": { Icon: () => null },
      "../shell/dashboard/styles": { panel: "" },
      "../shell/dashboard/useMenu": {
        useMenu: () => ({
          isOpen, toggle: () => (isOpen = !isOpen), close: () => (isOpen = false),
          rootRef: { current: null }, triggerRef: { current: null }, panelRef: { current: null },
        }),
      },
      "../../client/date-range": dates,
      "./controls": { BUTTON: "", BUTTON_ICON: "", BUTTON_PRIMARY: "", CONTROL_ICON: 16, SELECT: "" },
      "./calendarMonth": createReactHarness().load("src/components/ui/calendarMonth.tsx", {
        "../../client/date-range": dates,
        "../shell/dashboard/icons": { Icon: () => null },
        "./controls": { BUTTON_ICON: "", CONTROL_ICON: 16 },
      }),
      "./DayRangeFields": { __esModule: true, default: function DayRangeFields() { return null; } },
      "./TimeColumns": { __esModule: true, default: function TimeColumns() { return null; } },
    },
  );
  const calls: unknown[][] = [];
  const instance = harness.mount(() =>
    Picker({
      nowMs: NOW,
      onApply: (...args: unknown[]) => calls.push(["apply", ...args]),
      onClear: () => calls.push(["clear"]),
      ...props,
    }),
  );
  const all = () => elements(instance.current);
  const button = (label: string) => all().find((e) => e.type === "button" && textOf(e) === label)!;
  const day = (needle: string) =>
    all().find((e) => e.type === "button" && String(e.props["aria-label"]).includes(needle))!;
  const click = (el: { props: Record<string, unknown> }) => {
    (el.props.onClick as () => void)();
    instance.render();
  };
  return { instance, all, button, day, click, calls };
}

const timeColumns = (p: ReturnType<typeof mount>) =>
  p.all().filter((e) => typeof e.type === "function" && e.type.name === "TimeColumns");

test("isoDay dan parseIsoDay saling membalik; tanggal mustahil ditolak", () => {
  assert.equal(dates.isoDay({ year: 2026, month: 10, day: 6 }), "2026-11-06");
  assert.deepEqual(dates.parseIsoDay("2026-11-06"), { year: 2026, month: 10, day: 6 });
  assert.equal(dates.parseIsoDay("2026-02-30"), null);
  assert.equal(dates.parseIsoDay("6-11-2026"), null);
});

test("mode tanggal: tanpa pilihan jam; satu hari = from sama dengan to", () => {
  const p = mount({ dateOnly: true, from: null, to: null });
  assert.equal(timeColumns(p).length, 0);
  assert.match(textOf(p.instance.current), /picker\.startDate – picker\.endDate/);
  p.click(p.day("6 Desember 2026"));
  p.click(p.button("picker.apply"));
  assert.deepEqual(p.calls, [["apply", "2026-12-06", "2026-12-06"]]);
});

test("mode tanggal: rentang lebih dari satu tahun diterima", () => {
  const p = mount({ dateOnly: true, from: "2024-01-01", to: "2026-12-01" });
  p.click(p.button("picker.apply"));
  assert.deepEqual(p.calls, [["apply", "2024-01-01", "2026-12-01"]]);
});

test("mode tanggal: teks tombol tanpa jam dan WIB; hapus filter memanggil onClear", () => {
  const p = mount({ dateOnly: true, from: "2026-11-06", to: "2026-11-20" });
  const text = textOf(p.instance.current);
  assert.match(text, /6 Nov 2026 – 20 Nov 2026/);
  assert.doesNotMatch(text, /WIB/);
  p.click(p.button("picker.clear"));
  assert.deepEqual(p.calls, [["clear"]]);
});

test("mode dashboard tetap punya dua pilihan jam dan WIB", () => {
  const p = mount({ fromMs: NOW - 86_400_000, toMs: NOW });
  assert.equal(timeColumns(p).length, 1);
  assert.match(textOf(p.instance.current), /WIB/);
});

test("mode tanggal: preset N hari terakhir mencakup tepat N hari termasuk hari ini", () => {
  for (const [preset, from] of [["picker.last7Days", "2026-12-08"], ["picker.last28Days", "2026-11-17"]]) {
    const p = mount({ dateOnly: true, from: null, to: null });
    p.click(p.button(preset));
    p.click(p.button("picker.apply"));
    assert.deepEqual(p.calls, [["apply", from, "2026-12-14"]], preset);
  }
});

test("parseDateTimeInput dan dateTimeInputValue saling membalik; nilai rusak ditolak", () => {
  const parts = { year: 2026, month: 11, day: 22, hour: 5, minute: 7 };
  assert.equal(dates.dateTimeInputValue(parts), "2026-12-22T05:07");
  assert.deepEqual(dates.parseDateTimeInput("2026-12-22T05:07"), parts);
  for (const bad of ["", "2026-12-22", "2026-02-30T05:00", "2026-12-22T24:00"]) {
    assert.equal(dates.parseDateTimeInput(bad), null);
  }
});
