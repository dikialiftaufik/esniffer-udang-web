import assert from "node:assert/strict";
import test from "node:test";
import * as historyNav from "../../../../../src/features/chambers/client/history-nav.ts";
import * as datetime from "../../../../../src/shared/time/datetime.ts";
import { createReactHarness, elements } from "../../../../helpers/react-harness.ts";

// "Mulai dari (WIB)" baru diterapkan saat blur atau Enter: setiap ketikan di
// datetime-local tidak boleh memuat ulang grafik, kartu, dan tabel.

const NOW = Date.parse("2026-12-09T05:00:00.000Z"); // 12.00 WIB
const START = Date.parse("2026-12-09T02:00:00.000Z"); // 09.00 WIB

function setup() {
  const harness = createReactHarness();
  const HistoryBar = harness.load<{ default: (props: unknown) => unknown }>(
    "src/features/chambers/components/dashboard/HistoryBar.tsx",
    {
      "../../../../client/i18n/I18nProvider": { useI18n: () => ({ t: (key: string) => key }) },
      "../../../../components/shell/dashboard/icons": { Icon: () => null },
      "../../../../shared/time/datetime.ts": datetime,
      "../../client/history-nav": historyNav,
    },
  ).default;
  const starts: number[] = [];
  const ui = harness.mount(() =>
    HistoryBar({
      startMs: START,
      rangeMs: 3_600_000,
      nowMs: NOW,
      onStart: (ms: number) => starts.push(ms),
      onShift: () => {},
      onLive: () => {},
    }),
  );
  const input = () => elements(ui.current).find((e) => e.type === "input")!;
  const handler = (name: string) => input().props[name] as (e: unknown) => void;
  const event = (value: string, key?: string) => ({ key, target: { value }, currentTarget: { value } });
  return {
    starts,
    alert: () => elements(ui.current).find((e) => e.props.role === "alert"),
    type(value: string) {
      handler("onChange")(event(value));
      ui.render();
    },
    blur(value: string) {
      handler("onBlur")(event(value));
      ui.render();
    },
    key(value: string, key: string) {
      handler("onKeyDown")(event(value, key));
      ui.render();
    },
  };
}

test("mengetik tanggal valid belum menerapkan awal jendela", () => {
  const bar = setup();
  bar.type("2026-12-09T08:00");
  bar.type("2026-12-09T08:30");
  assert.deepEqual(bar.starts, []);
});

test("blur menerapkan awal jendela yang diketik", () => {
  const bar = setup();
  bar.type("2026-12-09T08:30");
  bar.blur("2026-12-09T08:30");
  assert.deepEqual(bar.starts, [Date.parse("2026-12-09T01:30:00.000Z")]);
});

test("Enter menerapkan awal jendela; tombol lain tidak", () => {
  const bar = setup();
  bar.type("2026-12-09T07:15");
  bar.key("2026-12-09T07:15", "a");
  assert.deepEqual(bar.starts, []);
  bar.key("2026-12-09T07:15", "Enter");
  assert.deepEqual(bar.starts, [Date.parse("2026-12-09T00:15:00.000Z")]);
});

test("awal di masa depan langsung ditolak dengan role=alert dan tidak diterapkan", () => {
  const bar = setup();
  bar.type("2026-12-09T13:00");
  assert.ok(bar.alert(), "peringatan masa depan tampil saat mengetik");
  bar.blur("2026-12-09T13:00");
  bar.key("2026-12-09T13:00", "Enter");
  assert.deepEqual(bar.starts, []);
  bar.type("2026-12-09T10:00");
  assert.equal(bar.alert(), undefined);
});
