# Peta Struktur eSniffer

Halaman ini menjawab satu pertanyaan: **"perubahan X saya taruh di folder mana?"**
Kalau jawabannya tidak ada di sini, struktur belum jelas — tambahkan barisnya,
jangan menebak.

Dokumen pendamping: [architecture.md](architecture.md) (peta sistem),
[development.md](development.md) (perintah harian), [testing.md](testing.md)
(suite test), dan [ADR 0001](adr/0001-struktur-modular.md) (alasan keputusan).

## 1. Prinsip

1. **Feature-first, bukan framework-first.** Folder level atas menjelaskan
   domain (`batches`, `chambers`, `devices`, `notifications`), bukan jenis file.
2. **Route adalah adapter tipis.** `src/app/api/**/route.ts` hanya membaca
   request, mendeklarasikan peran/CSRF, memanggil satu service, dan mengembalikan
   respons.
3. **Service adalah rumah aturan.** Query Prisma, transaksi, CSV, dan aturan
   domain tinggal di `features/<fitur>/<slice>/server/` atau `src/server/`.
4. **Batas diperiksa mesin.** `npm run check:structure` dan `npm run check:size`
   menegakkan aturan di bawah; bukan sekadar konvensi.

## 2. Pohon direktori ringkas

```text
src/
├── app/                    # routing + adapter HTTP
│   ├── (app)/              # shell dashboard: header, footer, AuthProvider
│   ├── (auth)/             # shell login tanpa header dashboard
│   ├── (dashboard)/        # dashboard v2: theme.css (token .v2), font, DashboardShell
│   ├── api/v1/**/route.ts  # adapter tipis (≤ 150 baris)
│   └── uploads/[...path]/  # penyaji file upload (node:fs sengaja di sini)
├── features/
│   ├── auth/{client,pages}/            # AuthProvider, LoginPage
│   ├── batches/
│   │   ├── pages/                       # halaman fitur
│   │   ├── batch/server/                # service CRUD batch + lock
│   │   ├── group/server/                # service grup, kalibrasi, sesi grup
│   │   ├── session/server/              # service sesi + ekspor sesi
│   │   ├── calibration/server/          # service stream kalibrasi batch
│   │   ├── photo/server/                # service foto batch
│   │   ├── draft/server/                # service batch draft
│   │   ├── dataset/server/              # service ekspor dataset/ML
│   │   └── server/                      # helper model domain (serializer, parser)
│   ├── chambers/{admin,history,monitoring}/server/
│   ├── devices/server/
│   └── notifications/{components,server}/
├── components/
│   ├── shell/              # AppHeader, Nav, UserMenu, Footer
│   │   └── dashboard/      # navbar v2: DashboardHeader, MobileNav, menu, styles.ts
│   └── ui/                 # primitive lintas fitur
├── client/                 # utilitas browser lintas fitur
├── server/                 # http, auth, db, logging, mqtt, runtime, ingest, export
├── shared/                 # murni: telemetry/, time/, dataset/, calibration/
└── worker/                 # proses ingestion terpisah
```

## 3. Tabel keputusan

| Perubahan | Lokasi |
| --- | --- |
| Endpoint HTTP baru | `src/app/api/v1/<domain>/route.ts` (adapter) + service di `features/<fitur>/<slice>/server/` |
| Query/transaksi Prisma | service fitur (`features/**/server/`) atau `src/server/` |
| Aturan domain murni dipakai lintas fitur | `src/shared/<domain>/` |
| Aturan domain khusus satu fitur | `features/<fitur>/model/` |
| Komponen khusus satu fitur | `features/<fitur>/components/` atau `<slice>/components/` |
| Hook data satu fitur | `features/<fitur>/hooks/` |
| Komponen generik (tombol, dialog, ikon) | `src/components/ui/` |
| Header, navigasi, menu akun | `src/components/shell/` (dashboard v2: `src/components/shell/dashboard/`) |
| Kelas tombol/select/chip/segmen dashboard v2 | `src/features/chambers/components/dashboard/controls.ts` ([design system §11.4.4](design-system.md#1144-kontrol-bersama-controlsts)) |
| Aturan tampilan dashboard murni (badge, urutan sensor, rentang tanggal) | `src/features/chambers/client/` + tes di `test/unit/features/chambers/client/` |
| Utilitas browser lintas fitur | `src/client/` |
| Helper HTTP (response, error, validasi, pagination) | `src/server/http/` |
| Helper CSV/ekspor | `src/server/export/` |
| Kode khusus ingestion MQTT | `src/server/ingest/` |
| Provider aplikasi/auth | `features/auth/client/AuthProvider.tsx` (satu-satunya impor lintas fitur yang diizinkan) |
| Test unit | `test/unit/<mencerminkan src>/` |
| Test DB/API | `test/integration/db/`, `test/integration/api/` |
| Test browser/MQTT penuh | `test/e2e/`, `test/deployment/` |
| Guardrail | `scripts/checks/` |
| Alat development | `scripts/dev/` |
| Operasi manual | `scripts/ops/` |
| Runner test | `scripts/test/` |

Aturan pembuatan folder: **jangan** membuat folder kosong, dan folder baru hanya
dibuat bila ada minimal dua modul dengan tanggung jawab berbeda. Slice dengan
satu berkas tetap datar.

## 4. Aturan dependensi (diperiksa `check:structure`)

| Area | Boleh bergantung pada | Dilarang |
| --- | --- | --- |
| `app/` | halaman fitur, service, `server/http`, `shared` | Prisma/DB langsung (kecuali `/api/health/ready`), `worker` |
| `features/**` (browser) | fitur sendiri, `components/ui`, `components/shell`, `client`, `shared`, `features/auth/client/AuthProvider` | `src/server/`, `features/*/server/`, `src/worker/`, Prisma, Node builtin |
| `features/**/server/` | `shared`, `src/server/`, fitur sendiri | UI, hook, route, worker, autentikasi HTTP |
| `server/` | `shared`, server lain | fitur, UI, `app/`, worker |
| `worker/` | `shared`, `server`, service fitur terkait | `app/`, UI, hook browser |
| `shared/` | shared lain | React, Next, Prisma, Node builtin, `process.env`, browser storage |
| `client/` | `shared`, React | server, worker, DB, Node builtin |
| `test/` | semua kode produksi | menyalin logika produksi |

Aturan tambahan yang juga ditegakkan:

- route handler ≤ 150 baris; tidak mengimpor `@prisma/client` atau
  `server/db/client`;
- fitur tidak mengimpor internal fitur lain (kecuali `AuthProvider`);
- service tidak memanggil `requireAuth`/`verifyCsrfAndOrigin` — deklarasikan di
  route;
- `shared/` bebas `process.env`, `window`, `document`, localStorage, dan React.

## 5. Pola route dan service

```ts
// src/app/api/v1/batches/[batchId]/export/route.ts
import { withRoute } from "../../../../../../server/http/handler.ts";
import { exportBatchDataset } from "../../../../../../features/batches/dataset/server/export.ts";

export const GET = withRoute<{ batchId: string }>(
  { roles: ["VIEWER", "ADMIN"] },
  (env) => exportBatchDataset(env),
);
```

```ts
// src/features/batches/dataset/server/export.ts
import type { ServiceEnv } from "../../../../server/http/handler.ts";

export async function exportBatchDataset({
  request,
  requestId,
  context,
}: ServiceEnv<{ batchId: string }>): Promise<Response> {
  // aturan domain + query; melempar AppError bila gagal
}
```

`withRoute(options, handler)` melakukan empat hal yang dulu disalin di setiap
route: `getRequestId`, verifikasi Origin/CSRF (`csrf: true`), `requireAuth`
(`roles`, default `["VIEWER", "ADMIN"]`), dan `errorResponse`. Route publik
memakai `publicRoute`/`publicRouteWithCsrf`.

## 6. Anggaran ukuran (diperiksa `check:size`)

| Jenis modul | Hard limit |
| --- | ---: |
| Route handler | 150 baris |
| Hook | 300 baris |
| Komponen/halaman | 400 baris |
| Modul `shared/` | 400 baris |
| Service server | 500 baris |
| Modul `worker/` | 500 baris |

Utang teknis lama dicatat di `scripts/checks/size-allowlist.json` dengan
`reason`, `owner`, dan `review`. Allowlist bersifat ratchet: berkas yang sudah
kembali di bawah anggaran **wajib** dihapus dari allowlist, dan pertumbuhan di
atas `max` langsung gagal.

## 7. Test

- `test/unit/<area>/` mencerminkan `src/` (mis. `test/unit/shared/time/`,
  `test/unit/server/http/`, `test/unit/features/batches/model/`).
- `test/integration/api/` mengimpor route handler asli; `test/integration/db/`
  menguji Prisma/transaksi.
- `test/e2e/` dan `test/deployment/` memakai HTTP/broker nyata.
- `npm run test:unit|test:db|test:api` memilih direktori lewat
  `scripts/test/run-tests.mjs`.

## 8. Cara memindahkan berkas

1. `git mv`, jangan copy-delete.
2. Cari semua import: `rg "<path lama>"`.
3. Perbarui `check:structure`, `package.json`, runner test, dan dokumentasi pada
   PR yang sama.
4. Pisahkan commit pemindahan dari perubahan logika.
5. Jalankan `npm run lint`, `typecheck`, `check:structure`, `check:size`,
   `check:docs`, `test:unit`, dan build.
