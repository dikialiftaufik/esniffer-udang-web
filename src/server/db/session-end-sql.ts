import { Prisma } from "@prisma/client";

/**
 * Waktu selesai efektif satu baris `measurement_sessions`: waktu selesai yang
 * tercatat, atau mulai + durasi rencana (default 900 detik) bila sesi masih
 * terbuka. Dipakai cek tumpang tindih dan konteks chamber agar keduanya selalu
 * sepakat kapan sesi dianggap berjalan.
 */
export const SESSION_END_SQL = Prisma.sql`COALESCE(ended_at_utc, started_at_utc + COALESCE(duration_seconds, 900) * INTERVAL '1 second')`;
