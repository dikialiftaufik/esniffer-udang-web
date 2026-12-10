import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { closeDb, prisma } from "../../../src/server/db/client.ts";
import {
  isStatementTimeout,
  mapQueryTimeout,
  withQueryTimeout,
} from "../../../src/server/db/query-timeout.ts";
import { HttpError } from "../../../src/server/http/errors.ts";
import { errorResponse } from "../../../src/server/http/response.ts";

/** Galat asli Postgres 57014: transaksi tes dengan batas sangat kecil. */
async function realStatementTimeout(): Promise<unknown> {
  try {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL statement_timeout = '20ms'");
      await tx.$queryRawUnsafe("SELECT pg_sleep(1)");
    });
  } catch (err) {
    return err;
  }
  assert.fail("pg_sleep seharusnya dibatalkan statement_timeout");
}

describe("Batas waktu kueri baca (statement_timeout)", () => {
  after(async () => {
    await closeDb();
  });

  it("withQueryTimeout memasang statement_timeout 15 dtk hanya di dalam transaksinya", async () => {
    const inside = await withQueryTimeout((tx) =>
      tx.$queryRawUnsafe<Array<{ statement_timeout: string }>>("SHOW statement_timeout"),
    );
    assert.equal(inside[0].statement_timeout, "15s");

    // SET LOCAL tidak bocor ke koneksi yang kembali ke pool.
    const outside = await prisma.$queryRawUnsafe<Array<{ statement_timeout: string }>>(
      "SHOW statement_timeout",
    );
    assert.notEqual(outside[0].statement_timeout, "15s");
  });

  it("galat 57014 asli dari Postgres dipetakan ke 503 QUERY_TIMEOUT", async () => {
    const err = await realStatementTimeout();
    assert.equal(isStatementTimeout(err), true);

    const mapped = mapQueryTimeout(err);
    assert.ok(mapped instanceof HttpError);
    assert.equal(mapped.status, 503);
    assert.equal(mapped.code, "QUERY_TIMEOUT");

    const response = errorResponse(mapped, "req-timeout");
    assert.equal(response.status, 503);
    const body = (await response.json()) as { error: { code: string; message: string } };
    assert.equal(body.error.code, "QUERY_TIMEOUT");
    assert.match(body.error.message, /15 detik/);
  });

  it("transaksi yang melewati batas waktu Prisma (P2028) juga menjadi 503 QUERY_TIMEOUT", async () => {
    let err: unknown;
    try {
      await prisma.$transaction(
        async (tx) => {
          await tx.$queryRawUnsafe("SELECT pg_sleep(0.3)::text");
          await tx.$queryRawUnsafe("SELECT 1");
        },
        { timeout: 50 },
      );
    } catch (caught) {
      err = caught;
    }
    assert.ok(err, "transaksi seharusnya diputus batas waktu Prisma");
    assert.equal(isStatementTimeout(err), true);
    const mapped = mapQueryTimeout(err);
    assert.ok(mapped instanceof HttpError);
    assert.equal(mapped.code, "QUERY_TIMEOUT");
  });

  it("galat lain tidak ikut dipetakan", () => {
    const other = new Error("boom");
    assert.equal(isStatementTimeout(other), false);
    assert.equal(mapQueryTimeout(other), other);
    assert.equal(isStatementTimeout(null), false);
  });

  it("kueri yang dibatalkan di dalam withQueryTimeout keluar sebagai QUERY_TIMEOUT", async () => {
    await assert.rejects(
      withQueryTimeout(async (tx) => {
        // Batas kecil hanya untuk tes: menimpa 15 dtk di transaksi yang sama.
        await tx.$executeRawUnsafe("SET LOCAL statement_timeout = '20ms'");
        return tx.$queryRawUnsafe("SELECT pg_sleep(1)");
      }),
      (err: unknown) =>
        err instanceof HttpError && err.status === 503 && err.code === "QUERY_TIMEOUT",
    );
  });
});
