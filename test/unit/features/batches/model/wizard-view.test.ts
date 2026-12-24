import assert from "node:assert";
import { describe, it } from "node:test";
import {
  defaultCaption, errorKey, flattenSlots, formStageStatus, prepState, testStageStatus, travelDuration,
} from "../../../../../src/features/batches/model/wizard-view.ts";
import { validateStepA, validateStepB, validateStepC } from "../../../../../src/features/batches/model/batch-wizard.ts";
import { valuesFromPayload, valuesToPayload, defaults } from "../../../../../src/features/batches/model/wizard-state.ts";

const NOW = Date.parse("2026-12-22T03:00:00Z");
const run = (first: number | null, second: number | null) => ({ mins: [30, 5], starts: [first, second] });
const ago = (mins: number) => NOW - mins * 60_000;

describe("prepState: ruang deteksi → kalibrasi berurutan → sesi", () => {
  const state = (chamberSaved: boolean, r: ReturnType<typeof run> | null) => prepState({ chamberSaved, run: r, nowMs: NOW });

  it("tanpa ruang deteksi semuanya terkunci, sekalipun kalibrasi lama sudah selesai", () => {
    assert.deepStrictEqual(state(false, run(ago(60), ago(10))), { chamber: "todo", calib1: "locked", calib2: "locked", sessionEnabled: false });
  });

  it("membuka tahap satu per satu", () => {
    assert.deepStrictEqual(state(true, null), { chamber: "done", calib1: "ready", calib2: "locked", sessionEnabled: false });
    assert.strictEqual(state(true, run(ago(1), null)).calib1, "running");
    assert.strictEqual(state(true, run(ago(31), null)).calib2, "ready");
    assert.strictEqual(state(true, run(ago(40), ago(1))).calib2, "running");
    assert.strictEqual(state(true, run(ago(40), ago(1))).sessionEnabled, false);
    assert.strictEqual(state(true, run(ago(40), ago(6))).sessionEnabled, true);
  });
});

describe("status tahap", () => {
  it("tahap formulir", () => {
    const of = (touched: boolean, errors: number, current: boolean, passed: boolean) =>
      formStageStatus({ touched, errors, current, passed });
    assert.strictEqual(of(false, 0, false, false), "empty");
    assert.strictEqual(of(false, 0, true, false), "active");
    assert.strictEqual(of(true, 0, false, false), "active");
    assert.strictEqual(of(true, 0, false, true), "filled");
    assert.strictEqual(of(true, 2, true, false), "error");
  });

  it("tahap pengujian mengikuti sesi", () => {
    assert.strictEqual(testStageStatus([], false), "empty");
    assert.strictEqual(testStageStatus([], true), "active");
    assert.strictEqual(testStageStatus([{ status: "open" }], false), "active");
    assert.strictEqual(testStageStatus([{ status: "complete" }], false), "filled");
    assert.strictEqual(testStageStatus([{ status: "locked" }], false), "filled");
    assert.strictEqual(testStageStatus([{ status: "incomplete" }], false), "error");
  });
});

describe("pembantu tampilan", () => {
  it("durasi perjalanan dari berangkat", () => {
    assert.deepStrictEqual(travelDuration("2026-12-22T05:00", "2026-12-22T07:25"), { hours: 2, minutes: 25 });
    assert.strictEqual(travelDuration("", "2026-12-22T07:25"), null);
    assert.strictEqual(travelDuration("2026-12-22T08:00", "2026-12-22T07:00"), null);
  });

  it("keterangan bawaan dan slot foto", () => {
    assert.strictEqual(defaultCaption("suhu", 2, "room_temp"), "suhu-udang2-tahap1-sr");
    assert.strictEqual(defaultCaption("berat", 1, "cold"), "berat-udang1-tahap1-sd");
    const file = new File(["x"], "a.jpg", { type: "image/jpeg" });
    assert.deepStrictEqual(flattenSlots([{ file: null, caption: "a" }, { file, caption: "b" }]), { photos: [file], photoCaptions: ["b"] });
  });

  it("setiap pesan validator punya kunci terjemahan", () => {
    const messages = new Set<string>();
    const collect = (errors: Record<string, string>) => Object.values(errors).forEach((m) => messages.add(m));
    const bad = { departedAt: "", coolerDeparture: "x", marketSource: "", sourceType: "", departureLocation: "", buyerName: "", buyerEmail: "a@" };
    collect(validateStepA(bad));
    collect(validateStepA({ ...bad, departedAt: "2026-12-22T13:00", marketSource: "x".repeat(101), coolerDeparture: "10000" }));
    collect(validateStepB({ departedAt: "2026-12-22T09:00", procuredAt: "2026-12-22T08:00", shrimpType: "", shrimpCount: "1.5", totalWeightG: "9999", coolerMarket: "", visualCheck: "x" }));
    collect(validateStepB({ departedAt: "", procuredAt: "salah", shrimpType: "vaname", shrimpCount: "1001", totalWeightG: "1", coolerMarket: "1", shrimpTemperatures: [], shrimpLengths: [] }));
    collect(validateStepC({ departedAt: "2026-12-22T05:00", procuredAt: "2026-12-22T06:00", arrivedAt: "2026-12-22T09:00", coolerLab: "1", deviationAck: false }));
    collect(validateStepC({ procuredAt: "2026-12-22T09:00", arrivedAt: "2026-12-22T08:00", coolerLab: "1", deviationAck: false }));
    for (const message of messages) assert.ok(errorKey(message), message);
    assert.strictEqual(errorKey("pesan lain"), null);
  });
});

describe("validator v2", () => {
  const stepA = { departedAt: "2026-12-22T06:00", coolerDeparture: "1", marketSource: "Ciroyom", sourceType: "market", departureLocation: "Lab", buyerName: "Sari", buyerEmail: "" };

  it("email kosong sah, format salah ditolak, pembeli wajib", () => {
    assert.deepStrictEqual(validateStepA(stepA), {});
    assert.ok(validateStepA({ ...stepA, buyerEmail: "sari@" }).buyerEmail);
    assert.ok(validateStepA({ ...stepA, buyerName: " " }).buyerName);
    assert.ok(validateStepA({ ...stepA, departureLocation: "" }).departureLocation);
  });

  it("durasi tiba dihitung dari berangkat", () => {
    const input = { departedAt: "2026-12-22T05:00", procuredAt: "2026-12-22T07:00", arrivedAt: "2026-12-22T08:01", coolerLab: "1", deviationAck: false };
    assert.match(validateStepC(input).arrivedAt ?? "", /3 jam/);
    assert.deepStrictEqual(validateStepC({ ...input, deviationAck: true }).arrivedAt, undefined);
    assert.strictEqual(validateStepC({ ...input, departedAt: "2026-12-22T06:00" }).arrivedAt, undefined);
  });

  it("temuan visual tiap udang wajib sah", () => {
    const errors = validateStepB({
      departedAt: "2026-12-22T06:00", procuredAt: "2026-12-22T07:00", shrimpType: "vaname", shrimpCount: "2", totalWeightG: "50",
      coolerMarket: "1", shrimpTemperatures: ["1", "1"], shrimpLengths: ["9", "9"], shrimpVisuals: ["normal", "soft"],
    });
    assert.deepStrictEqual(Object.keys(errors), ["shrimpVisual-2"]);
  });
});

describe("draf v2", () => {
  it("draf lama dengan satu temuan visual mengisi semua udang", () => {
    const values = valuesFromPayload({ shrimpCount: "3", visualCheck: "melanosis" });
    assert.deepStrictEqual(values.shrimpVisuals, ["melanosis", "melanosis", "melanosis"]);
    assert.strictEqual(values.buyerName, "");
  });

  it("field baru ikut tersimpan", () => {
    const payload = valuesToPayload({ ...defaults(), departureLocation: "Lab", buyerName: "Sari", buyerEmail: "a@b.co", shrimpVisuals: ["damaged"] }, ["beli"], ["datang"], ["berangkat"]);
    assert.strictEqual(payload.buyerEmail, "a@b.co");
    assert.deepStrictEqual(payload.shrimpVisuals, ["damaged"]);
    assert.deepStrictEqual(payload.departureCaptions, ["berangkat"]);
    assert.strictEqual(valuesFromPayload(payload).departureLocation, "Lab");
  });
});

describe("defaultCaption", () => {
  it("memakai nomor tahap; tanpa nomor tetap tahap 1", () => {
    assert.strictEqual(defaultCaption("suhu", 1, "cold", 2), "suhu-udang1-tahap2-sd");
    assert.strictEqual(defaultCaption("berat", 1, "room_temp"), "berat-udang1-tahap1-sr");
  });
});
