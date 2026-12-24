import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { observationTempMean } from "../../../../../src/features/batches/model/batch-wizard.ts";
import { stageStartProblem } from "../../../../../src/shared/dataset/stage-order.ts";
import { parseWibInput } from "../../../../../src/shared/time/wib-input.ts";
import { calibrationDone } from "../../../../../src/shared/calibration/calibration.ts";
import * as photoQueue from "../../../../../src/features/batches/client/photo-queue.ts";
import { createReactHarness } from "../../../../helpers/react-harness.ts";

// Jalankan handler UI asli dengan pengganti state/network, agar regresi cabang
// live/rentang terdeteksi tanpa menyalin logika handler ke dalam tes.
const source = ts.createSourceFile(
  "page.tsx",
  readFileSync(
    new URL(
      "../../../../../src/features/batches/hooks/useSessionModal.ts",
      import.meta.url,
    ),
    "utf8",
  ),
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
let handlerSource = "";
function findHandler(node: ts.Node): void {
  if (
    ts.isVariableDeclaration(node) &&
    node.name.getText(source) === "handleSessionModalSubmit" &&
    node.initializer
  ) {
    handlerSource = `const submit = ${node.initializer.getText(source)}; submit;`;
  }
  ts.forEachChild(node, findHandler);
}
findHandler(source);
assert.ok(handlerSource, "Handler pengiriman modal harus ditemukan");
const compiled = ts.transpileModule(handlerSource, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
  },
}).outputText;

function setup(overrides: Record<string, unknown> = {}) {
  const requests: Array<{
    url: string;
    payload: Record<string, unknown>;
    method: string;
  }> = [];
  const notices: string[] = [];
  const resetGroups: string[] = [];
  let resultSession: string | undefined;
  let refreshes = 0;
  let modal: Record<string, unknown> | null = {
    captureMode: "time_range",
    groupId: "BT-20261024-01-SR",
    timepointCode: "H6",
    chamberId: "chamber-1",
    startTimeWib: "2020-10-24T20:10",
    durationMinutes: 1,
    shrimpTemps: ["5", "5.5", "6"],
    shrimpWeightG: "480",
    photos: [],
    photoCaptions: [],
    ...overrides,
  };
  // Kalibrasi grup ini sudah selesai: dua tahap (2 langkah) habis beberapa menit lalu.
  type CalibRun = { mins: number[]; starts: Array<number | null> } | null;
  const calibRun: Record<string, CalibRun> = {
    "BT-20261024-01-SR": {
      mins: [1, 1],
      starts: [Date.now() - 120_000, Date.now() - 60_000],
    },
  };
  const context = {
    sessionModal: modal,
    parseWibInput,
    observationTempMean,
    stageStartProblem,
    MAX_PHOTO_CAPTION_LENGTH: 140,
    chunkPhotos: photoQueue.chunkPhotos,
    calibRun,
    nowMs: Date.now(),
    calibrationDone,
    resetCalibration: (groupId: string) => resetGroups.push(groupId),
    batchId: "BT-20261024-01",
    setError: () => {},
    openEdit: () => {},
    batch: {
      sampleGroups: [
        {
          groupId: "BT-20261024-01-SR",
          coldStorageMode: "chamber",
          chamberId: null as string | null,
        },
      ],
    },
    setSessionModal: (update: unknown) => {
      modal = typeof update === "function" ? update(modal) : update;
    },
    callJson: async (url: string, payload: Record<string, unknown>) => {
      requests.push({ url, payload, method: "POST" });
      return { sessionId: "SES-20261024-H6-SR", _meta: { linkedReadings: 30 } };
    },
    apiFetch: async (url: string, init: RequestInit) => {
      requests.push({
        url,
        payload: JSON.parse(String(init.body)),
        method: String(init.method),
      });
      return new Response(
        JSON.stringify({ data: { sessionId: "SES-20261024-H6-SR" } }),
      );
    },
    notify: (message: string) => notices.push(message),
    openResult: (id: string) => {
      resultSession = id;
    },
    refresh: () => {
      refreshes++;
    },
  };
  return {
    context,
    requests,
    notices,
    resetGroups,
    submit: () => (runInNewContext(compiled, context) as () => Promise<void>)(),
    get modal() {
      return modal;
    },
    get resultSession() {
      return resultSession;
    },
    get refreshes() {
      return refreshes;
    },
  };
}

test("buat sesi rentang waktu mengirim POST, menautkan data, dan membuka hasil setelah konfirmasi server", async () => {
  const h = setup();
  await h.submit();
  assert.equal(h.requests.length, 1);
  assert.equal(h.requests[0].method, "POST");
  assert.equal(h.requests[0].url, "/api/v1/groups/BT-20261024-01-SR/sessions");
  assert.equal(h.requests[0].payload.startedAtUtc, "2020-10-24T13:10:00.000Z");
  assert.equal(h.requests[0].payload.endedAtUtc, "2020-10-24T13:11:00.000Z");
  assert.equal(h.requests[0].payload.autoBackfill, true);
  assert.equal(h.requests[0].payload.chamberId, "chamber-1");
  assert.equal(h.requests[0].payload.durationSeconds, 60);
  assert.equal(h.resultSession, "SES-20261024-H6-SR");
  assert.match(h.notices[0], /30 data sensor berhasil dikaitkan/);
  assert.equal(h.modal, null);
  assert.equal(h.refreshes, 1);
});

test("suhu tahap baru dikirim sebagai rata-rata baris per ekor", async () => {
  const h = setup({ captureMode: "live" });
  await h.submit();
  assert.equal(h.requests[0].payload.shrimpTempC, 5.5);
});

test("baris suhu belum lengkap memblokir pembuatan sesi", async () => {
  for (const shrimpTemps of [
    ["5", "", "6"],
    ["5", "abc", "6"],
    ["5", "5,5", "6"],
  ]) {
    const h = setup({ captureMode: "live", shrimpTemps });
    await h.submit();
    assert.equal(
      h.requests.length,
      0,
      `baris ${JSON.stringify(shrimpTemps)} tidak boleh terkirim`,
    );
    assert.equal(h.notices.length, 0);
    assert.ok(h.modal?.err, "pesan galat harus tampil di modal");
  }
});

test("suhu di luar acuan protokol tetap dikirim sebagai rata-rata (tanpa rentang)", async () => {
  // Nilai ekstrem tidak lagi memblokir: yang tersimpan adalah rata-rata baris.
  const h = setup({ captureMode: "live", shrimpTemps: ["5", "99", "6"] });
  await h.submit();
  assert.equal(h.requests.length, 1);
  assert.equal(h.requests[0].payload.shrimpTempC, 36.67);
});

test("jumlah udang per sesi yang belum terbaca memblokir sesi dengan pesan pengelompokan", async () => {
  const h = setup({ captureMode: "live", shrimpTemps: [] });
  await h.submit();
  assert.equal(h.requests.length, 0);
  assert.match(String(h.modal?.err), /Edit kelompok/);
});

test("rekam langsung membuat sesi tanpa rentang historis", async () => {
  const h = setup({ captureMode: "live" });
  await h.submit();
  assert.equal(h.requests.length, 1);
  assert.equal(h.requests[0].method, "POST");
  assert.equal(h.requests[0].payload.autoBackfill, undefined);
  assert.equal(h.requests[0].payload.startedAtUtc, undefined);
  assert.match(h.notices[0], /berhasil dimulai/);
  // Server sudah menghabiskan kalibrasinya; reset dari klien bisa menghapus
  // kalibrasi baru milik perangkat lain.
  assert.deepEqual(h.resetGroups, []);
});

test("rekam langsung ditolak bila hitungan kalibrasi belum habis", async () => {
  const h = setup({ captureMode: "live" });
  // Baru mulai 30 detik dari durasi 5 menit: langkah 2 belum jalan.
  h.context.calibRun = {
    "BT-20261024-01-SR": { mins: [5, 5], starts: [Date.now() - 30_000, null] },
  };
  await h.submit();
  assert.equal(h.requests.length, 0);
  assert.match(String(h.modal?.err), /kalibrasi/i);
  assert.deepEqual(h.resetGroups, []);
});

test("rekam langsung ditolak bila kalibrasi belum pernah dimulai", async () => {
  const h = setup({ captureMode: "live" });
  h.context.calibRun = {};
  await h.submit();
  assert.equal(h.requests.length, 0);
  assert.match(String(h.modal?.err), /kalibrasi/i);
});

test("durasi dari form tahap tersimpan sebagai durationSeconds, bukan angka tetap", async () => {
  // Satu-satunya isian durasi ada di modal; nilai operator harus ikut terkirim
  // supaya baris DB dan rentang jam di kolom Tahap sesuai isian.
  for (const durationMinutes of [1, 15, 25, 120]) {
    const h = setup({ captureMode: "live", durationMinutes });
    await h.submit();
    assert.equal(
      h.requests[0].payload.durationSeconds,
      durationMinutes * 60,
      `durasi ${durationMinutes} mnt`,
    );
  }
});

test("durasi di luar 1-120 menit memblokir pembuatan sesi", async () => {
  for (const durationMinutes of [0, 121, Number.NaN]) {
    const h = setup({ captureMode: "live", durationMinutes });
    await h.submit();
    assert.equal(
      h.requests.length,
      0,
      `durasi ${String(durationMinutes)} tidak boleh terkirim`,
    );
    assert.match(String(h.modal?.err), /durasi/i);
  }
});

test("chamber grup yang tersimpan dipakai ketika pilihan sesi belum diubah", async () => {
  const h = setup({ chamberId: undefined });
  h.context.batch.sampleGroups[0].chamberId = "saved-cold-chamber";
  await h.submit();
  assert.strictEqual(h.requests[0].payload.chamberId, "saved-cold-chamber");
});

test("kegagalan server atau respons tanpa sesi tidak menampilkan sukses", async () => {
  for (const response of ["reject", "missing-session"]) {
    const h = setup();
    h.context.callJson = async () => {
      if (response === "reject") throw new Error("Server gagal menyimpan sesi");
      return {} as Awaited<ReturnType<typeof h.context.callJson>>;
    };
    await h.submit();
    assert.equal(h.notices.length, 0);
    assert.equal(h.resultSession, undefined);
    assert.equal(h.refreshes, 0);
    assert.ok(h.modal?.err);
  }
});

/** Memasang hook asli dengan satu tahap OPEN yang durasinya sudah lama habis. */
async function mountWithExpiredStage(isAdmin: boolean, fails = false) {
  const harness = createReactHarness();
  const { useStageLifecycle } = harness.load<{ useStageLifecycle: (o: object) => object }>(
    "src/features/batches/hooks/useStageLifecycle.ts",
    {},
  );
  const calls: Array<{ url: string; payload: unknown }> = [];
  const session = { sessionId: "s1", timepointCode: "H0", status: "open", startedAtUtc: "2020-01-01T00:00:00.000Z", durationSeconds: 900 };
  let refreshes = 0;
  const options = {
    batch: { sampleGroups: [{ groupId: "g1", sessions: [session] }] },
    nowMs: Date.parse("2020-01-01T02:00:00.000Z"),
    isAdmin,
    setBusy() {},
    setError() {},
    notify() {},
    openResult() {},
    refresh() {
      refreshes++;
    },
    callJson: async (url: string, payload: unknown) => {
      calls.push({ url, payload });
      if (fails) throw new Error("gagal");
    },
  };
  const hook = harness.mount(() => useStageLifecycle(options));
  await hook.flush();
  if (fails) {
    // Detik-detik berikutnya tidak boleh mengirim ulang.
    options.nowMs += 1000;
    await hook.flush();
    assert.equal(refreshes, 1);
  }
  return calls;
}

test("auto-selesai VIEWER tidak memanggil /complete", async () => {
  assert.equal((await mountWithExpiredStage(false)).length, 0);
});

test("auto-selesai ADMIN mengirim auto, tanpa klaim pembersihan", async () => {
  const calls = await mountWithExpiredStage(true);
  assert.equal(calls[0].url, "/api/v1/sessions/s1/complete");
  assert.deepStrictEqual({ ...(calls[0].payload as object) }, { auto: true });
});

test("auto-selesai yang gagal hanya dicoba sekali lalu memuat ulang", async () => {
  assert.equal((await mountWithExpiredStage(true, true)).length, 1);
});
