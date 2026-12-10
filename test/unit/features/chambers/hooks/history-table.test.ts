import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createReactHarness } from "../../../../helpers/react-harness.ts";
import * as history from "../../../../../src/features/chambers/client/history.ts";
import * as table from "../../../../../src/features/chambers/client/history-table.ts";
import type { TimeWindow } from "../../../../../src/features/chambers/client/ranges.ts";
import * as datetime from "../../../../../src/shared/time/datetime.ts";

type Args = { chamberId: string; deviceId: string | null; window: TimeWindow };
type Result = {
  rows: Array<{ id: string }>;
  total: number | null;
  page: number;
  pageSize: number;
  sort: string;
  order: string;
  isLoading: boolean;
  error: string | null;
  aboveCount: number;
  setPage: (page: number) => void;
  setPageSize: (size: number) => void;
  setSort: (field: string) => void;
  refresh: () => void;
  downloadCsv: () => Promise<void>;
  isExporting: boolean;
  exportError: string | null;
};

const MIN = 60_000;
const NOW = Date.parse("2026-12-09T03:00:00.000Z");
const live = (rangeMs: number, nowMs = NOW): TimeWindow => ({
  fromMs: nowMs - rangeMs,
  toMs: nowMs,
  anchor: "now",
});

function pageBody(id: string, snapshot = "42", total = 120, above = 0) {
  return {
    data: [{ id, measuredAt: "2026-12-09T02:59:00.000Z", values: {} }],
    meta: {
      page: 1,
      limit: 25,
      total,
      snapshotWatermark: snapshot,
      aboveWatermarkCount: above,
    },
  };
}

function setup(initial: Args) {
  const harness = createReactHarness();
  const requests: URL[] = [];
  const downloads: string[] = [];
  let respond: (url: URL) => Response | Promise<Response> = (url) =>
    url.pathname.endsWith("/export")
      ? new Response("measured_at\r\n")
      : Response.json(pageBody("row-1"));
  const aborted: boolean[] = [];
  const apiFetch = async (input: string, init?: RequestInit) => {
    const url = new URL(input, "http://x");
    requests.push(url);
    aborted.push(false);
    const at = aborted.length - 1;
    init?.signal?.addEventListener("abort", () => (aborted[at] = true));
    return respond(url);
  };
  const globals = {
    document: {
      body: { appendChild() {}, removeChild() {} },
      createElement: () => {
        const link = {
          href: "",
          download: "",
          click: () => downloads.push(link.download),
        };
        return link;
      },
    },
    window: {
      URL: { createObjectURL: () => "blob:test", revokeObjectURL() {} },
    },
  };
  const { useHistoryTable } = harness.load<{
    useHistoryTable: (args: Args) => Result;
  }>(
    "src/features/chambers/hooks/useHistoryTable.ts",
    {
      "../../../shared/time/datetime.ts": datetime,
      "../../auth/client/AuthProvider": { useAuth: () => ({ apiFetch }) },
      "../client/history.ts": history,
      "../client/history-table.ts": table,
    },
    globals,
  );
  let args = initial;
  const ui = harness.mount(() => useHistoryTable(args));
  return {
    ui,
    requests,
    downloads,
    aborted,
    get current() {
      return ui.current;
    },
    set(patch: Partial<Args>) {
      args = { ...args, ...patch };
      ui.render();
    },
    setRespond(fn: typeof respond) {
      respond = fn;
    },
    history: () => requests.filter((u) => !u.pathname.endsWith("/export")),
  };
}

const base: Args = {
  chamberId: "CH-01",
  deviceId: "device-original",
  window: live(15 * MIN),
};

test("CSV, halaman, dan urutan memakai rentang dan snapshot yang dibekukan; Refresh membekukan ulang", async () => {
  const s = setup(base);
  await s.ui.flush();
  const first = s.history()[0];
  assert.equal(first.searchParams.get("page"), "1");
  assert.equal(first.searchParams.get("limit"), "25");
  assert.equal(first.searchParams.get("sort"), "measuredAt");
  assert.equal(first.searchParams.get("order"), "desc");
  assert.equal(first.searchParams.get("snapshotWatermark"), null);
  assert.equal(first.searchParams.get("deviceId"), "device-original");
  assert.equal(s.current.total, 120);

  // Jendela live bergeser tiap detik: tabel tidak boleh ikut bergeser.
  s.set({ window: live(15 * MIN, NOW + 1_000) });
  await s.ui.flush();
  s.set({ window: live(15 * MIN, NOW + 2_000) });
  await s.ui.flush();
  assert.equal(s.history().length, 1);

  await s.current.downloadCsv();
  const csv = s.requests.at(-1)!;
  assert.equal(csv.pathname, "/api/v1/chambers/CH-01/export");
  assert.equal(csv.searchParams.get("from"), first.searchParams.get("from"));
  assert.equal(csv.searchParams.get("to"), first.searchParams.get("to"));
  assert.equal(csv.searchParams.get("timeZone"), "Asia/Jakarta");
  assert.equal(csv.searchParams.get("snapshotWatermark"), "42");
  assert.equal(csv.searchParams.get("deviceId"), "device-original");
  assert.match(s.downloads[0], /^esniffer_CH-01_.*_WIB\.csv$/);

  s.current.refresh();
  s.ui.render();
  await s.ui.flush();
  const again = s.history().at(-1)!;
  assert.equal(again.searchParams.get("snapshotWatermark"), null);
  assert.equal(again.searchParams.get("page"), "1");
  assert.equal(
    again.searchParams.get("to"),
    new Date(NOW + 2_000).toISOString(),
  );
});

test("respons rentang lama yang datang belakangan tidak menimpa hasil rentang terbaru", async () => {
  const s = setup(base);
  await s.ui.flush();
  const pending: Array<(res: Response) => void> = [];
  s.setRespond(
    () => new Promise<Response>((resolve) => pending.push(resolve)),
  );
  s.set({ window: live(60 * MIN) });
  s.ui.render(); // render susulan setelah efek pembekuan mengubah state
  s.set({ window: live(4 * 60 * MIN) });
  s.ui.render();
  assert.equal(pending.length, 2);
  pending[1](Response.json(pageBody("rentang-baru", "200", 7)));
  await s.ui.flush();
  pending[0](Response.json(pageBody("rentang-lama", "100", 3)));
  await s.ui.flush();
  assert.deepEqual(
    s.current.rows.map((r) => r.id),
    ["rentang-baru"],
  );
  assert.equal(s.current.total, 7);
  assert.equal(s.aborted[1], true, "permintaan lama dibatalkan");
});

test("pindah halaman, urutan, dan ukuran halaman mempertahankan batas, perangkat, dan snapshot", async () => {
  const s = setup(base);
  await s.ui.flush();
  const first = s.history()[0];
  s.set({ window: live(15 * MIN, NOW + 5_000) });

  s.current.setPage(2);
  s.ui.render();
  await s.ui.flush();
  s.current.setSort("mq137Raw");
  s.ui.render();
  await s.ui.flush();
  s.current.setPageSize(50);
  s.ui.render();
  await s.ui.flush();

  const rest = s.history().slice(1);
  assert.ok(rest.length >= 3);
  for (const page of rest) {
    assert.equal(page.searchParams.get("from"), first.searchParams.get("from"));
    assert.equal(page.searchParams.get("to"), first.searchParams.get("to"));
    assert.equal(page.searchParams.get("snapshotWatermark"), "42");
    assert.equal(page.searchParams.get("deviceId"), "device-original");
  }
  const last = rest.at(-1)!;
  assert.equal(last.searchParams.get("sort"), "mq137Raw");
  assert.equal(last.searchParams.get("limit"), "50");
  assert.equal(last.searchParams.get("page"), "1", "ganti ukuran kembali ke halaman 1");
  assert.equal(s.current.page, 1);
});

test("rentang atau perangkat berubah membekukan ulang tanpa snapshot lama", async () => {
  const s = setup(base);
  await s.ui.flush();
  s.set({ window: live(60 * MIN) });
  await s.ui.flush();
  assert.equal(s.history().at(-1)!.searchParams.get("snapshotWatermark"), null);
  s.set({ deviceId: "device-new" });
  await s.ui.flush();
  const last = s.history().at(-1)!;
  assert.equal(last.searchParams.get("deviceId"), "device-new");
  assert.equal(last.searchParams.get("snapshotWatermark"), null);
});

test("CSV di atas batas baris server: 413 menjadi pesan kamus", async () => {
  const s = setup(base);
  await s.ui.flush();
  s.setRespond(
    () =>
      new Response(JSON.stringify({ error: { code: "PAYLOAD_TOO_LARGE" } }), {
        status: 413,
      }),
  );
  await s.current.downloadCsv();
  s.ui.render();
  assert.equal(s.current.exportError, "table.csvTooLarge");
  assert.equal(s.downloads.length, 0);
});

test("aboveCount dan galat muat dibaca dari respons", async () => {
  const s = setup(base);
  s.setRespond(() => Response.json(pageBody("r", "42", 10, 4)));
  s.set({ window: live(60 * MIN) });
  await s.ui.flush();
  assert.equal(s.current.aboveCount, 4);
  s.setRespond(() => new Response("{}", { status: 500 }));
  s.current.refresh();
  s.ui.render();
  await s.ui.flush();
  assert.equal(s.current.error, "table.error");
});

test("bekukan ulang karena rentang/perangkat/chamber mengosongkan baris dan total; Refresh tidak", async () => {
  const s = setup(base);
  await s.ui.flush();
  assert.deepEqual(s.current.rows.map((r) => r.id), ["row-1"]);
  const pending: Array<(res: Response) => void> = [];
  s.setRespond(() => new Promise<Response>((resolve) => pending.push(resolve)));

  // Refresh: baris lama tetap tampil (redup) sampai halaman baru datang.
  s.current.refresh();
  s.ui.render();
  s.ui.render(); // render susulan setelah efek pembekuan mengubah state
  assert.deepEqual(s.current.rows.map((r) => r.id), ["row-1"]);
  assert.equal(s.current.total, 120);
  assert.equal(s.current.isLoading, true);

  // Rentang baru: data lama milik jendela lain → kosong + memuat.
  s.set({ window: live(60 * MIN) });
  s.ui.render();
  assert.equal(s.current.rows.length, 0);
  assert.equal(s.current.total, null);
  assert.equal(s.current.isLoading, true);

  pending.at(-1)!(Response.json(pageBody("rentang-baru", "7", 3)));
  await s.ui.flush();
  assert.deepEqual(s.current.rows.map((r) => r.id), ["rentang-baru"]);

  s.set({ deviceId: "device-lain" });
  s.ui.render();
  assert.equal(s.current.rows.length, 0);
  assert.equal(s.current.total, null);
  s.set({ chamberId: "CH-02" });
  s.ui.render();
  assert.equal(s.current.total, null);
});

test("galat setelah bekukan ulang tidak menampilkan baris lingkup lama", async () => {
  const s = setup(base);
  await s.ui.flush();
  s.setRespond(() => new Response("boom", { status: 500 }));
  s.set({ window: live(60 * MIN) });
  await s.ui.flush();
  assert.equal(s.current.error, "table.error");
  assert.equal(s.current.rows.length, 0);
  assert.equal(s.current.total, null);
});

test("Refresh dengan total 0: memuat sejak render pertama, bukan kotak kosong", async () => {
  const s = setup(base);
  s.setRespond(() => Response.json({ ...pageBody("x", "1", 0), data: [] }));
  await s.ui.flush();
  assert.equal(s.current.total, 0);
  assert.equal(s.current.isLoading, false);
  s.setRespond(() => new Promise<Response>(() => {}));
  s.current.refresh();
  s.ui.render();
  s.ui.render(); // render susulan setelah efek pembekuan mengubah state
  assert.equal(s.current.isLoading, true);
});

test("pesan batas CSV tidak menyebut angka: batasnya diatur server", async () => {
  // Batas ekspor bisa diatur lewat konfigurasi server (MAX_EXPORT_ROWS), jadi
  // angka tetap di kamus bisa salah.
  for (const locale of ["id", "en"]) {
    const dictionary = JSON.parse(
      readFileSync(new URL(`../../../../../src/client/i18n/${locale}.json`, import.meta.url), "utf8"),
    ) as Record<string, string>;
    assert.doesNotMatch(dictionary["table.csvTooLarge"], /\d/);
  }
});
