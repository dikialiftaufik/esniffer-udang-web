import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildCsvRow, latencyMs } from "../../../../src/server/export/csv.ts";

const at = (ms: number) => new Date(Date.UTC(2026, 11, 16, 3, 0, 0, ms));

describe("latencyMs", () => {
  it("menghitung selisih terima dan ukur dalam milidetik", () => {
    assert.equal(latencyMs(at(0), at(250)), 250);
  });

  it("kosong bila waktu ukur tidak ada", () => {
    assert.equal(latencyMs(null, at(250)), "");
  });

  it("mempertahankan nilai negatif sebagai angka", () => {
    assert.equal(latencyMs(at(40), at(0)), -40);
    assert.equal(buildCsvRow([latencyMs(at(40), at(0))]), "-40\r\n");
  });
});
