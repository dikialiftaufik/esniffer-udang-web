/**
 * Jumlah pesan yang ditolak worker karena alat belum dipasangkan ke chamber.
 * Hook peringatan hanya mengembalikan angka ini; kalimatnya dari kamus.
 */

import assert from "node:assert/strict";
import test from "node:test";
import { rejectedMessageCount } from "../../../../../src/features/chambers/client/ingest-health.ts";

test("menjumlahkan penolakan ASSIGNMENT_NOT_FOUND per alat dan semua hasil pengirim tak dikenal", () => {
  const payload = {
    data: {
      devices: [
        { outcomes: { "rejected:ASSIGNMENT_NOT_FOUND": 3, accepted: 900 } },
        { outcomes: { accepted: 10 } },
      ],
      unknownSenders: [{ outcomes: { rejected: 2, other: 1 } }],
    },
  };
  assert.equal(rejectedMessageCount(payload), 6);
});

test("tidak ada penolakan atau payload rusak → null (tidak ada peringatan)", () => {
  assert.equal(rejectedMessageCount({ data: { devices: [{ outcomes: { accepted: 5 } }] } }), null);
  assert.equal(rejectedMessageCount(null), null);
  assert.equal(rejectedMessageCount({ data: { devices: "x", unknownSenders: [{ outcomes: { a: "2" } }] } }), null);
});
