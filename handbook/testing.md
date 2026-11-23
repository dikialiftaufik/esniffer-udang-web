# Pengujian

Jalankan dari root dengan Node.js 22. Runner menggunakan `node:test`, assertion bawaan Node, dan native TypeScript stripping. React/TSX regression tertentu ditranspilasi dengan TypeScript di dalam harness; worker tetap diuji tanpa menjalankan bootstrap otomatis.

| Perintah                  | Cakupan                                            | Prasyarat                       |
| ------------------------- | -------------------------------------------------- | ------------------------------- |
| `npm run lint`            | ESLint source dan tooling bersama                  | Dependency terpasang            |
| `npm run typecheck`       | TypeScript seluruh source/test                     | Prisma Client sudah di-generate |
| `npm run check:structure` | Batas import + route tipis + cross-feature         | Dependency terpasang            |
| `npm run check:size`      | Anggaran ukuran modul dan allowlist              | Dependency terpasang            |
| `npm run check:repo`      | Kebersihan index Git dan struktur source           | Git                             |
| `npm run check:docs`      | Tautan file dan anchor panduan                     | File handbook                   |
| `npm run test:unit`       | `test/unit/` (mencerminkan `src/`)                 | Tanpa DB/broker eksternal       |
| `npm run test:db`         | `test/integration/db/`                             | Database khusus test            |
| `npm run test:api`        | `test/integration/api/`                            | Database khusus test            |
| `npm test`                | Unit, DB, API berurutan                            | Database khusus test            |
| `npm run test:e2e`        | HTTP nyata, browser, MQTT, full stack              | Build, DB, broker, Chrome       |
| `npm run test:deployment` | Broker TLS/reconnect                               | DB, Docker, OpenSSL             |
| `npm run test:all`        | Semua suite                                        | Semua prasyarat di atas         |

Daftar file tanpa menjalankan test: `node scripts/test/run-tests.mjs --list all`. Discovery rekursif tidak bergantung ekspansi glob shell. DB/API/e2e/deployment dijalankan serial agar fixture dan transaksi tidak saling mengganggu. `test/unit/` mengikuti struktur `src/` (mis. `test/unit/shared/time/`, `test/unit/server/http/`); `test/integration/api` mengimpor route handler asli sehingga perubahan adapter `withRoute` tetap teruji. File root test dipindah ke unit; `runtime-config.test.ts` termasuk API karena mengimpor readiness route dan DB client.

## Database uji

Test integrasi menulis dan menghapus data. Buat database terpisah, contohnya `esniffer_test`, dengan role lokal. Set `TEST_DATABASE_URL` melalui environment atau `.env` lokal; runner meneruskannya sebagai `DATABASE_URL` kepada proses test. Nama database wajib mengandung `test` atau `refactor`; runner menolak mode produksi. Untuk setup awal Prisma, set `DATABASE_URL` ke URL database test di terminal yang sama sebelum migrasi/seed.

```sh
npx prisma generate
npx prisma migrate deploy
npm run db:seed
npm test
```

Gunakan terminal khusus test; kembalikan `DATABASE_URL` development ketika selesai. Runner tidak melakukan migrasi atau seed otomatis, dan tidak mengganti konfigurasi produksi.

## Browser dan MQTT

Set `CHROME_PATH` ke executable Chrome/Chromium. Contoh PowerShell:

```powershell
$env:CHROME_PATH = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
npm run test:e2e
```

Linux/macOS menggunakan `export CHROME_PATH=/path/to/chrome`. Browser test memakai Puppeteer Core yang tidak mengunduh browser. MQTT e2e memerlukan broker uji pada endpoint yang dibaca test. Test yang skip karena broker tidak tersedia bukan bukti ingestion lulus.

## Verifikasi perubahan

Pertahankan regression test WIB/UTC, server-clock, konflik draf, kalibrasi/SSE, modal sesi create/edit, snapshot history dan CSV. Setelah ekstraksi handler, harness harus menguji fungsi implementasi sebenarnya; jangan menggantinya dengan salinan logika dalam test.

Pada PR, jalankan lint/typecheck/guardrail, unit/DB/API, build `npm run build -- --webpack`, HTTP smoke, serta Docker runtime/migration pada CI. Full browser/MQTT/TLS membutuhkan environment tambahan. Catat `PASS`, `FAIL`, `SKIP`, dan `NOT RUN` secara terpisah; firmware membutuhkan Arduino toolchain dan hardware untuk verifikasi sensor/Nextion.
