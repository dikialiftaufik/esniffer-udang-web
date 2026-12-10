/**
 * Batas waktu untuk kueri baca rentang panjang (summary, series, halaman
 * riwayat). Pool database hanya beberapa koneksi; satu kueri yang berjalan
 * menit-an bisa menahan semua permintaan lain. `SET LOCAL statement_timeout`
 * membuat Postgres sendiri yang membatalkan kueri, dan hanya berlaku di dalam
 * transaksi ini, jadi koneksi yang kembali ke pool tidak ikut berubah.
 */

import type { Prisma } from "@prisma/client";
import { queryTimeout } from "../http/errors.ts";
import { postgresErrorCode } from "../http/response.ts";
import { prisma } from "./client.ts";

/** Konstan, bukan masukan pengguna: satu-satunya teks SQL di sini. */
const SET_STATEMENT_TIMEOUT = "SET LOCAL statement_timeout = '15s'";
/** SQLSTATE query_canceled (termasuk karena statement_timeout). */
const QUERY_CANCELED = "57014";
/**
 * Galat Prisma saat transaksi interaktif melewati `timeout`-nya. Satu kueri
 * dibatasi 15 dtk oleh Postgres, tetapi beberapa kueri berurutan dalam satu
 * transaksi bisa melewati batas total ini lebih dulu.
 */
const PRISMA_TRANSACTION_TIMEOUT = "P2028";
/**
 * Batas total transaksi interaktif Prisma (bawaan 5 dtk); di atas 15 dtk agar
 * satu kueri lambat diputus Postgres lebih dulu.
 */
const TRANSACTION_TIMEOUT_MS = 20_000;
/** Menunggu koneksi pool selama batas koneksi pool (bawaan Prisma 2 dtk). */
const MAX_WAIT_MS = 5_000;

export function isStatementTimeout(err: unknown): boolean {
  if (typeof err !== "object" || err === null) return false;
  const code = (err as { code?: unknown }).code;
  return (
    postgresErrorCode(err) === QUERY_CANCELED ||
    code === QUERY_CANCELED ||
    code === PRISMA_TRANSACTION_TIMEOUT
  );
}

/** Galat batas waktu → 503 QUERY_TIMEOUT; galat lain diteruskan apa adanya. */
export function mapQueryTimeout(err: unknown): unknown {
  return isStatementTimeout(err) ? queryTimeout() : err;
}

/**
 * Menjalankan `work` dalam satu transaksi dengan statement_timeout 15 dtk.
 * Semua kueri di dalam `work` wajib memakai `tx`: memanggil `prisma` global di
 * sini memakai koneksi kedua dan bisa saling tunggu saat pool penuh.
 */
export async function withQueryTimeout<T>(
  work: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  try {
    return await prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe(SET_STATEMENT_TIMEOUT);
        return work(tx);
      },
      { maxWait: MAX_WAIT_MS, timeout: TRANSACTION_TIMEOUT_MS },
    );
  } catch (err) {
    throw mapQueryTimeout(err);
  }
}
