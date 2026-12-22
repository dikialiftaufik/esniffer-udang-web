import assert from "node:assert/strict";
import test from "node:test";
import { clampPan, clampZoom, MAX_ZOOM, MIN_ZOOM } from "../../../src/client/photo-zoom.ts";

test("zoom dibatasi antara ukuran pas dan perbesaran terbesar", () => {
  assert.equal(clampZoom(0.5), MIN_ZOOM);
  assert.equal(clampZoom(2.5), 2.5);
  assert.equal(clampZoom(9), MAX_ZOOM);
});

test("geser tidak melewati tepi foto; foto yang muat tidak bisa digeser", () => {
  assert.equal(clampPan(500, 2, 400, 400), 200);
  assert.equal(clampPan(-500, 2, 400, 400), -200);
  assert.equal(clampPan(50, 1, 400, 600), 0);
});
