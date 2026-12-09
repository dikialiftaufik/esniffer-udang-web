import assert from "node:assert/strict";
import test from "node:test";
import { createReactHarness } from "../../../../helpers/react-harness.ts";

type Item = {
  id: string;
  kind: string;
  message: string;
  readAt: string | null;
  createdAt: string;
  batchId: string | null;
  sessionId: string | null;
};
type State = {
  isSignedIn: boolean;
  unreadCount: number;
  items: Item[];
  hasMore: boolean;
  isLoading: boolean;
  hasError: boolean;
  reload(): void;
  loadMore(): void;
  markRead(id: string): Promise<void>;
  markAllRead(): Promise<void>;
  audioEnabled: boolean;
  setAudioEnabled(enabled: boolean): void;
};
type Call = { url: string; method: string };

const item = (id: string, readAt: string | null = null): Item => ({
  id,
  kind: "warmup_stable",
  message: `pesan ${id}`,
  readAt,
  createdAt: "2026-12-09T03:00:00.000Z",
  batchId: null,
  sessionId: null,
});

function setup(options: {
  user?: object | null;
  unread?: number;
  pages?: Array<{ data: Item[]; nextCursor: string | null }>;
  failList?: boolean;
}) {
  const harness = createReactHarness();
  const calls: Call[] = [];
  let unread = options.unread ?? 0;
  const pages = [...(options.pages ?? [])];
  let failList = options.failList ?? false;
  const apiFetch = async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    calls.push({ url, method });
    if (url.endsWith("/unread-count"))
      return Response.json({ data: { count: unread } });
    if (url.startsWith("/api/v1/notifications?")) {
      if (failList) return new Response(null, { status: 500 });
      const page = pages.shift() ?? { data: [], nextCursor: null };
      return Response.json({ data: page.data, meta: { nextCursor: page.nextCursor } });
    }
    if (url.endsWith("/read-all")) {
      unread = 0;
      return Response.json({ data: { updated: 1 } });
    }
    if (url.endsWith("/read")) {
      unread = Math.max(0, unread - 1);
      return Response.json({ data: {} });
    }
    throw new Error(`URL tak terduga: ${url}`);
  };
  const intervals: Array<{ fn: () => void; ms: number; cleared: boolean }> = [];
  const audios: Array<{ loop: boolean; volume: number; src: string; paused: boolean }> = [];
  class FakeAudio {
    loop = false;
    volume = 1;
    paused = true;
    currentTime = 0;
    src: string;
    constructor(src: string) {
      this.src = src;
      audios.push(this);
    }
    play() {
      this.paused = false;
      return Promise.resolve();
    }
    pause() {
      this.paused = true;
    }
  }
  const user = options.user === undefined ? { id: "u1" } : options.user;
  const { useNotifications } = harness.load<{
    useNotifications: (isOpen: boolean) => State;
  }>(
    "src/features/notifications/hooks/useNotifications.ts",
    {
      "../../auth/client/AuthProvider": { useAuth: () => ({ user, apiFetch }) },
    },
    {
      setInterval: (fn: () => void, ms: number) => {
        intervals.push({ fn, ms, cleared: false });
        return intervals.length - 1;
      },
      clearInterval: (i: number) => {
        intervals[i].cleared = true;
      },
      Audio: FakeAudio,
    },
  );
  let isOpen = false;
  const ui = harness.mount(() => useNotifications(isOpen));
  return {
    ui,
    calls,
    intervals,
    audios,
    open() {
      isOpen = true;
      ui.render();
    },
    setFailList(next: boolean) {
      failList = next;
    },
  };
}

test("tanpa user: tidak mengambil apa pun", async () => {
  const h = setup({ user: null });
  await h.ui.flush();
  assert.equal(h.ui.current.isSignedIn, false);
  assert.equal(h.calls.length, 0);
  assert.equal(h.intervals.length, 0);
});

test("hitung belum dibaca saat mount lalu tiap 30 detik", async () => {
  const h = setup({ unread: 3 });
  await h.ui.flush();
  assert.equal(h.ui.current.unreadCount, 3);
  const countCalls = () =>
    h.calls.filter((c) => c.url === "/api/v1/notifications/unread-count").length;
  assert.equal(countCalls(), 1);
  const active = h.intervals.filter((i) => !i.cleared);
  assert.equal(active.length, 1);
  assert.equal(active[0].ms, 30_000);
  active[0].fn();
  await h.ui.flush();
  assert.equal(countCalls(), 2);
});

test("riwayat dimuat sekali saat dibuka, lalu muat lebih memakai cursor", async () => {
  const h = setup({
    pages: [
      { data: [item("a"), item("b")], nextCursor: "c1" },
      { data: [item("c")], nextCursor: null },
    ],
  });
  await h.ui.flush();
  assert.equal(h.calls.some((c) => c.url.startsWith("/api/v1/notifications?")), false);
  h.open();
  await h.ui.flush();
  assert.deepEqual(h.ui.current.items.map((n) => n.id), ["a", "b"]);
  assert.equal(h.ui.current.hasMore, true);
  const lists = () => h.calls.filter((c) => c.url.startsWith("/api/v1/notifications?"));
  assert.equal(lists().length, 1);
  assert.equal(lists()[0].url, "/api/v1/notifications?limit=10");

  h.ui.current.loadMore();
  await h.ui.flush();
  assert.equal(lists()[1].url, "/api/v1/notifications?limit=10&cursor=c1");
  assert.deepEqual(h.ui.current.items.map((n) => n.id), ["a", "b", "c"]);
  assert.equal(h.ui.current.hasMore, false);
});

test("tandai satu dan tandai semua dibaca memperbarui daftar dan hitungan", async () => {
  const h = setup({
    unread: 2,
    pages: [{ data: [item("a"), item("b")], nextCursor: null }],
  });
  h.open();
  await h.ui.flush();
  await h.ui.current.markRead("a");
  await h.ui.flush();
  assert.ok(h.calls.some((c) => c.url === "/api/v1/notifications/a/read" && c.method === "PATCH"));
  assert.notEqual(h.ui.current.items[0].readAt, null);
  assert.equal(h.ui.current.items[1].readAt, null);
  assert.equal(h.ui.current.unreadCount, 1);

  await h.ui.current.markAllRead();
  await h.ui.flush();
  assert.ok(h.calls.some((c) => c.url === "/api/v1/notifications/read-all" && c.method === "PATCH"));
  assert.ok(h.ui.current.items.every((n) => n.readAt !== null));
  assert.equal(h.ui.current.unreadCount, 0);
});

test("gagal memuat riwayat ditandai, dan reload mengambil ulang", async () => {
  const h = setup({ failList: true, pages: [{ data: [item("a")], nextCursor: null }] });
  h.open();
  await h.ui.flush();
  assert.equal(h.ui.current.hasError, true);
  assert.equal(h.ui.current.items.length, 0);
  h.setFailList(false);
  h.ui.current.reload();
  await h.ui.flush();
  assert.equal(h.ui.current.hasError, false);
  assert.deepEqual(h.ui.current.items.map((n) => n.id), ["a"]);
});

test("audio lonceng dibuat saat diaktifkan dan dilepas saat dimatikan", async () => {
  const h = setup({});
  await h.ui.flush();
  assert.equal(h.audios.length, 0);
  h.ui.current.setAudioEnabled(true);
  h.ui.render();
  assert.equal(h.ui.current.audioEnabled, true);
  assert.equal(h.audios.length, 1);
  assert.equal(h.audios[0].loop, true);
  assert.equal(h.audios[0].volume, 0.6);
  h.ui.current.setAudioEnabled(false);
  h.ui.render();
  assert.equal(h.ui.current.audioEnabled, false);
  assert.equal(h.audios[0].paused, true);
});
