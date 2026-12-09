import assert from "node:assert/strict";
import test from "node:test";
import { createReactHarness } from "../../../../helpers/react-harness.ts";
import * as ranges from "../../../../../src/features/chambers/client/ranges.ts";
import * as series from "../../../../../src/features/chambers/client/series.ts";

type State = {
  range: string;
  sensor: string;
  view: string;
  mode: string;
  startMs: number | null;
  set: (patch: Record<string, unknown>) => void;
};

const NOW = Date.parse("2026-12-09T03:00:00.000Z");

function setup(query = "") {
  const clock = { nowMs: NOW };
  const harness = createReactHarness();
  let params = new URLSearchParams(query);
  const replaced: string[] = [];
  const { useDashboardState } = harness.load<{ useDashboardState: () => State }>(
    "src/features/chambers/hooks/useDashboardState.ts",
    {
      "next/navigation": {
        useRouter: () => ({
          replace: (href: string) => {
            replaced.push(href);
            params = new URL(href, "http://x").searchParams;
          },
        }),
        usePathname: () => "/chamber/CH-01",
        useSearchParams: () => params,
      },
      "../../../client/client-clock": { serverNowMs: () => clock.nowMs },
      "../client/ranges": ranges,
      "../client/series": series,
    },
  );
  const ui = harness.mount(useDashboardState);
  return {
    ui,
    clock,
    replaced,
    /** Menerapkan patch lalu membaca ulang state dari URL hasilnya. */
    apply(patch: Record<string, unknown>) {
      ui.current.set(patch);
      ui.render();
      return ui.current;
    },
  };
}

test("tanpa query: bawaan 15m, mq137, grafik, live", () => {
  const { ui } = setup();
  const s = ui.current;
  assert.deepEqual(
    [s.range, s.sensor, s.view, s.mode, s.startMs],
    ["15m", "mq137", "chart", "live", null],
  );
});

test("nilai tak dikenal jatuh ke bawaan, 24h dibaca 1d", () => {
  const bad = setup("range=zz&sensor=co2&view=pie&mode=x&start=bukan").ui.current;
  assert.deepEqual(
    [bad.range, bad.sensor, bad.view, bad.mode, bad.startMs],
    ["15m", "mq137", "chart", "live", null],
  );
  assert.equal(setup("range=24h").ui.current.range, "1d");
});

test("query dibaca: kelima kunci", () => {
  const s = setup(
    "range=4h&sensor=hum&view=table&mode=history&start=2026-12-08T00%3A00%3A00.000Z",
  ).ui.current;
  assert.deepEqual(
    [s.range, s.sensor, s.view, s.mode, s.startMs],
    ["4h", "hum", "table", "history", Date.parse("2026-12-08T00:00:00.000Z")],
  );
});

test("masuk mode riwayat selalu mengisi startMs, tidak pernah null", () => {
  const h = setup("range=1h");
  const s = h.apply({ mode: "history" });
  assert.equal(s.mode, "history");
  assert.equal(s.startMs, NOW - 3_600_000);
  assert.match(h.replaced[0], /mode=history/);
  assert.match(h.replaced[0], /start=2026-12-09T02%3A00%3A00.000Z/);
});

test("startMs yang diberikan pemanggil dipakai", () => {
  const h = setup();
  const start = Date.parse("2026-12-01T00:00:00.000Z");
  assert.equal(h.apply({ mode: "history", startMs: start }).startMs, start);
});

test("URL riwayat tanpa start memakai jangkar tetap, jendela tidak bergeser", () => {
  const h = setup("mode=history&range=15m");
  assert.equal(h.ui.current.startMs, NOW - 900_000);
  h.clock.nowMs += 60_000;
  h.ui.render();
  assert.equal(h.ui.current.startMs, NOW - 900_000);
});

test("ganti rentang di mode riwayat mempertahankan waktu mulai", () => {
  const h = setup("mode=history&range=1h&start=2026-12-08T00%3A00%3A00.000Z");
  const s = h.apply({ range: "4h" });
  assert.equal(s.range, "4h");
  assert.equal(s.startMs, Date.parse("2026-12-08T00:00:00.000Z"));
});

test("kembali ke live menghapus start dari URL", () => {
  const h = setup("mode=history&start=2026-12-08T00%3A00%3A00.000Z");
  const s = h.apply({ mode: "live" });
  assert.equal(s.mode, "live");
  assert.equal(s.startMs, null);
  assert.doesNotMatch(h.replaced.at(-1)!, /start=/);
});

test("parameter lain di URL tidak hilang", () => {
  const h = setup("foo=bar");
  h.apply({ sensor: "temp" });
  assert.match(h.replaced[0], /foo=bar/);
  assert.match(h.replaced[0], /sensor=temp/);
  assert.match(h.replaced[0], /^\/chamber\/CH-01\?/);
});

test("URL riwayat tanpa start yang sah ditulis ulang sekali dengan jangkar", () => {
  const h = setup("mode=history&range=15m");
  assert.equal(h.replaced.length, 1);
  assert.match(h.replaced[0], /start=2026-12-09T02%3A45%3A00.000Z/);
  h.ui.render();
  assert.equal(h.replaced.length, 1, "URL yang sudah punya start tidak ditulis lagi");
  assert.equal(setup("mode=history&start=bukan").replaced.length, 1);
  assert.equal(setup("mode=history&start=2026-12-08T00%3A00%3A00.000Z").replaced.length, 0);
  assert.equal(setup("range=1h").replaced.length, 0);
});

test("start epoch ms diterima seperti ISO", () => {
  const s = setup(`mode=history&start=${Date.parse("2026-12-08T00:00:00.000Z")}`).ui.current;
  assert.equal(s.startMs, Date.parse("2026-12-08T00:00:00.000Z"));
});
