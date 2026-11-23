# E-Sniffer Web Dashboard

Dashboard pencatatan & monitoring e-nose udang (Next.js App Router + PostgreSQL/Prisma + MQTT worker).
Data chamber, sesi observasi batch udang, dan telemetri sensor terhubung lewat worker ingestion MQTT terpisah.

## Mulai membaca

- [Setup pengembangan](handbook/development.md): instalasi, konfigurasi, web dan worker.
- [Arsitektur dan alur data](handbook/architecture.md): domain, HTTP, MQTT, Prisma, WIB/UTC.
- [Peta struktur](handbook/structure.md): "perubahan X taruh di folder mana" + aturan batas dan anggaran ukuran.
- [Pengujian](handbook/testing.md) dan [kontribusi](CONTRIBUTING.md): lokasi perubahan dan verifikasi.
- [Operasi produksi](handbook/operations.md): deploy, health, backup dan rollback.
- [Menghubungkan perangkat](handbook/device-setup.md), [glossary](handbook/glossary.md), [design system](handbook/design-system.md).

## Peta proyek

```text
src/app/           adapter routing Next.js; route handler tipis (withRoute)
src/features/      batch (+slice batch/group/session/calibration/photo/draft/dataset), chamber (+monitoring/history/admin), devices, auth, notifikasi
src/components/    shell/ (header, nav, menu akun, footer) dan ui/ primitive
src/server/        infrastruktur Node: http/, export/, ingest/, auth, DB, MQTT
src/shared/        kontrak dan aturan murni: telemetry/, time/, dataset/, calibration/
src/client/        sinkronisasi jam browser lintas fitur
src/worker/        daemon ingestion MQTT (proses terpisah)
test/              unit (mirror src/), integration/{api,db}, e2e, deployment, fixture
scripts/           checks/, dev/, ops/, test/
prisma/            schema, seed dan migration historis
firmware/          sketch ESP32 dan template konfigurasi
deploy/            Compose dan script produksi
docker/mosquitto/  konfigurasi broker
handbook/          dokumentasi bersama terkurasi + ADR
```

Peta penempatan berkas dan aturan batasnya ada di [handbook/structure.md](handbook/structure.md).

Web melayani HTTP/SSE. Worker berjalan di terminal/container terpisah dan menyimpan telemetri MQTT ke PostgreSQL. Keduanya berbagi package npm. Arsip pribadi dan eksperimen berada di `.local/`, diabaikan Git dan build.

## Getting Started

```bash
npm ci

# salin contoh env lalu sesuaikan DATABASE_URL / MQTT_URL / APP_BASE_URL
cp .env.example .env  # PowerShell: Copy-Item .env.example .env

# terapkan seluruh migrasi + generate prisma client
npx prisma migrate deploy
npx prisma generate

# seed akun demo: admin@esniffer.local / admin123, operator@esniffer.local / viewer123
npm run db:seed

npm run dev
# terminal terpisah, setelah broker siap:
# npm run worker:start
```

Buka [http://localhost:3000](http://localhost:3000) — halaman utama pencatatan berada di `/batches`.

## Environment

| Variabel                      | Keterangan                                                                                                                                                                                                 |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                | PostgreSQL runtime (wajib).                                                                                                                                                                                |
| `MQTT_URL` / `MQTT_ADMIN_URL` | Broker untuk worker ingestion & setup mosquitto (lihat [panduan perangkat](handbook/device-setup.md)).                                                                                                     |
| `APP_BASE_URL`                | Base URL publik. Wajib **https://** absolut di produksi (mis. `https://e-sniffer.stas-rg.com`) — dipakai allowlist Origin/CSRF (`src/server/auth/guard.ts`) dan `metadataBase` SEO (`src/app/layout.tsx`). |

## Zona waktu

Tampilan tanggal/jam dan input operator menggunakan **WIB (Asia/Jakarta, UTC+7)**,
termasuk grafik, notifikasi, serta filter riwayat. Zona waktu perangkat tidak
mengubah interpretasi input. Konversi dan format bersama ada di `src/shared/time/datetime.ts`.
Database, API, log, dan telemetri tetap memakai UTC untuk menyimpan instant waktu.
CSV chamber dan dataset mempertahankan kolom UTC serta menambahkan kolom berakhiran
`_wib` dengan offset `+07:00`; ekspor per sesi menyediakan `waktu_wib`.
Tanggal pada nama file ekspor chamber juga mengikuti WIB.
Unduhan chamber dari web menggunakan WIB pada kolom utama `measured_at` dan
`received_at` (`timeZone=Asia/Jakarta`); klien API tanpa parameter ini tetap menerima
UTC. Tabel riwayat membekukan rentang, perangkat, dan snapshot setelah diterapkan.
Unduhan memakai snapshot yang sama; input baru berlaku setelah **Terapkan Rentang**.
**Muat ulang** mengambil snapshot baru dengan batas waktu yang tetap sama.

## Database

Prasyarat: **PostgreSQL 12 atau lebih baru**. Migrasi `20261019070000_source_type_supermarket` memakai `ALTER TYPE ... ADD VALUE` yang baru boleh berjalan di dalam transaksi sejak PostgreSQL 12; versi lebih lama akan menggagalkan migrasi.

```bash
# terapkan seluruh migrasi
npx prisma migrate deploy

# cek migrasi dan schema.prisma tidak melenceng (drift check)
npm run db:drift
```

`npm run db:drift` memakai shadow database terpisah di server yang sama (`<DATABASE_URL>_shadow`, mis. `esniffer_dev_shadow`). Buat sekali dengan `createdb esniffer_dev_shadow`; override lewat env `SHADOW_DATABASE_URL` bila server melarang `CREATEDB`.

## Testing & kualitas

```bash
npm run typecheck   # tsc --noEmit
npx eslint .        # lint
npm run test:unit   # tes unit (node:test)
npm run test:db     # tes integrasi schema (TEST_DATABASE_URL)
npm run test:api    # tes HTTP API route handler (TEST_DATABASE_URL, serial)
```

Panduan pengembangan dan verifikasi berada di [handbook](handbook/development.md). Catatan pribadi dan rencana kerja tetap lokal.

Panduan pemula: [menghubungkan modem agar perangkat berstatus ONLINE di web](handbook/device-setup.md), mencakup pengaturan Wi-Fi, firmware, pemeriksaan koneksi, dan penanganan masalah.

Untuk internet dari HP dan dashboard publik, gunakan [panduan hotspot HP dengan web hosted](handbook/device-setup.md), termasuk penjelasan Wi-Fi bawaan ESP32 dan konfigurasi awal alat.
