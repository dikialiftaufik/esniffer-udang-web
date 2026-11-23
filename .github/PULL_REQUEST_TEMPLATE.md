## Ringkasan

<!-- Apa yang berubah dan mengapa. Satu paragraf. -->

## Jenis perubahan

- [ ] Perbaikan bug
- [ ] Fitur baru
- [ ] Restrukturisasi/pemindahan berkas (tanpa perubahan perilaku)
- [ ] Dokumentasi/guardrail
- [ ] Infrastruktur/deployment

## Dampak struktur

- [ ] Path baru sesuai tabel keputusan di `handbook/structure.md`
- [ ] Tidak ada folder kosong atau `utils`/`misc`/`common`
- [ ] Route handler ≤ 150 baris dan tidak mengimpor Prisma/DB langsung
- [ ] Tidak ada cross-feature import baru selain `features/auth/client/AuthProvider.tsx`
- [ ] Service tidak memanggil `requireAuth`/`verifyCsrfAndOrigin`
- [ ] Berkas baru di bawah anggaran ukuran, atau entri `scripts/checks/size-allowlist.json` diperbarui (alasan + pemilik + tanggal review)
- [ ] Test baru berada di mirror path `test/unit/<area>/` atau `test/integration/`

## Verifikasi

Tempel hasil perintah yang dijalankan (PASS/FAIL/SKIP, bukan asumsi):

- [ ] `npm run lint`
- [ ] `npm run typecheck`
- [ ] `npm run check:structure`
- [ ] `npm run check:size`
- [ ] `npm run check:repo`
- [ ] `npm run check:docs`
- [ ] `npm run test:unit`
- [ ] `npm run test:db`
- [ ] `npm run test:api`
- [ ] `npm run build -- --webpack` dan `npm run check:build`

## Perubahan perilaku

- [ ] Tidak ada perubahan URL, bentuk respons, status code, header `x-request-id`, topik MQTT, kontrak ACK, atau schema database
- [ ] Bila ada perubahan perilaku, dijelaskan di sini dan dipisahkan dari commit pemindahan berkas:

## Dokumentasi

- [ ] `handbook/structure.md`/`architecture.md`/`testing.md`/`development.md` diperbarui bila path atau aturan berubah
- [ ] ADR baru di `handbook/adr/` bila keputusan struktur berubah
