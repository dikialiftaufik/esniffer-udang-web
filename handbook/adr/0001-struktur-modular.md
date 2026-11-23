# ADR 0001 — Struktur modular feature-first dan route adapter tipis

- Status: Accepted
- Tanggal: 2026-11-23
- Konteks: implementasi `implementation plan.md` v2.0

## Konteks

Setelah v1 (source dipindah ke `src/`, `features/` dibentuk, browser/server
dipisah), masih tersisa empat masalah:

1. 39 dari 44 route handler mengimpor Prisma langsung, dan 15 di antaranya
   melewati 150 baris — route menjadi "service tersembunyi" yang sulit diuji.
2. `features/batches` adalah mega-feature; `src/shared/` berisi 15 berkas datar
   tanpa domain.
3. `parseWibInput` tinggal di dalam fitur batch tetapi dipakai fitur chamber.
4. Guardrail hanya memeriksa batas browser/server, belum batas route, ukuran,
   atau cross-feature.

## Keputusan

1. **Route adalah adapter.** Setiap route memakai `withRoute`/`publicRoute` dari
   `src/server/http/handler.ts` yang memegang request-id, CSRF/Origin,
   autentikasi+peran, dan pemetaan error. Route hanya mendeklarasikan peran dan
   memanggil satu service.
2. **Service menerima `ServiceEnv`.** Body handler lama dipindahkan apa adanya
   ke `features/<fitur>/<slice>/server/*.ts`; service tidak memanggil
   `requireAuth`.
3. **Slice domain di dalam fitur.** `features/batches/{batch,group,session,
   calibration,photo,draft,dataset}/server` menjadi rumah service; helper model
   domain tetap di `features/batches/server`.
4. **`shared/` dikelompokkan per domain** (`telemetry`, `time`, `dataset`,
   `calibration`) dan tetap murni (tanpa `process.env`, React, Prisma, Node
   builtin).
5. **Aturan dipindahkan ke pemilik domain.** `parseWibInput`/`wibInputToUtcIso`
   pindah ke `src/shared/time/wib-input.ts`.
6. **Shell dipisah dari layout.** `components/shell/{AppHeader,Nav,UserMenu,
   Footer}.tsx`, route group `(app)` dan `(auth)`, root layout hanya
   `html`/`body`/metadata.
7. **Guardrail menjadi ratchet.** `check:structure` menambah aturan route,
   cross-feature, dan auth-di-service; `check:size` menegakkan anggaran ukuran
   dengan allowlist beralasan.
8. **Test mencerminkan source.** `test/unit/**` mengikuti struktur `src/`;
   `test/api` dan `test/db` menjadi `test/integration/{api,db}`.

## Konsekuensi

- Positif: route mudah dibaca dan diuji; aturan domain dapat dipakai ulang
  (worker, test, ekspor); konflik merge menurun karena berkas besar dipecah;
  pelanggaran baru langsung gagal di CI.
- Negatif/biaya: beberapa service masih mengambil `Request` (ekspor/stream)
  karena membutuhkan sinyal abort dan header; 16 berkas UI besar masih di
  allowlist dan perlu dekomposisi lanjutan; `withRoute` menambah satu lapisan
 tidak langsung pada stack trace.
- Tidak berubah: URL, bentuk respons, status code, header `x-request-id`, topik
  MQTT, kontrak ACK, schema database, dan aturan penelitian.

## Tindak lanjut

1. Dekomposisi komponen > 400 baris (lihat `size-allowlist.json`).
2. Pecah `worker/daemon.ts` setelah e2e MQTT tersedia di CI.
3. Hapus entri allowlist yang sudah memenuhi anggaran setiap kuartal.
