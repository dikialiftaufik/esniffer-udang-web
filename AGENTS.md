# Panduan agen AI — E-Sniffer

Berkas ini dibaca agen AI (Claude Code, Codex, Cursor, dll.) sebelum mengubah repo. Isinya aturan singkat; rinciannya ada di `handbook/`. Bila berkas ini bertentangan dengan handbook, handbook yang benar dan berkas ini diperbarui.

## Baca dulu

| Topik | Dokumen |
| --- | --- |
| Setup, perintah, branch | [handbook/development.md](handbook/development.md), [CONTRIBUTING.md](CONTRIBUTING.md) |
| Letak kode dan batas import | [handbook/structure.md](handbook/structure.md) |
| Arsitektur data, MQTT, waktu | [handbook/architecture.md](handbook/architecture.md) |
| Pengujian | [handbook/testing.md](handbook/testing.md) |
| UI, token, komponen | [handbook/design-system.md](handbook/design-system.md) — untuk dashboard v2 terutama §4.3–§4.4, §5.5, §8.5, §11.3–§11.5.1, §19.4 |

Next.js di repo ini (v16) bisa berbeda dari data latih: periksa `node_modules/next/dist/docs/` sebelum memakai API Next yang tidak pasti.

## Aturan UI dashboard v2 (`/chamber/[chamberId]`, `/batches`)

1. **Cari dulu, jangan buat baru.**
   - Tombol, select, chip, segmen → `src/components/ui/controls.ts` (`BUTTON`, `BUTTON_PRIMARY`, `BUTTON_ACTION`, `BUTTON_ICON`, `SELECT`, `CHIP`, `SEGMENT_*`, `CONTROL_ICON`). Tambah variasi di belakang konstanta (`${BUTTON} w-full sm:w-auto`), jangan salin kelasnya.
   - Tombol ikon/panel navbar → `src/components/shell/dashboard/styles.ts` (`iconButton`, `panel`, `panelSheet`).
   - Warna → token di `src/app/(dashboard)/theme.css` lewat `var(--…)`; warna sensor lewat kelas `.c-*` (`--c`, `--t`, `--tx2`, `--ic`). Tidak ada HEX atau warna Tailwind mentah di komponen.
   - Urutan sensor → `CARD_ORDER` di `src/features/chambers/client/sensor-cards.ts` (MQ-137, MQ-136, MQ-4, Suhu, Kelembapan). Kartu, kolom tabel, dan CSV mengikutinya.
   - Format angka/waktu → `src/client/i18n/format.ts`; rentang tanggal WIB → `src/client/date-range.ts`; nama chamber → `src/client/i18n/chamber-name.ts`.
2. **Mobile-first.** Tulis kelas untuk 375 px dulu, lalu `md:` (768) dan `xl:` (1280). Jangan menambah breakpoint lain. Tata letak yang bergantung lebar komponen memakai container query (`@container` + `@min-[…]:`), bukan panjang teks. Halaman tidak boleh bergulir horizontal; tabel bergulir di dalam region-nya sendiri. Di bawah 768 px navigasi ada di menu hamburger (`MobileNav.tsx`).
3. **Grid 8 pt.** Kontrol 40 px (`h-10`), target laci mobile 48 px, jarak 8/16/24 px (`gap-2`/`gap-4`/`gap-x-6`), radius 8/12/16 px (`rounded-lg`/`xl`/`2xl`), ikon 16/20 px. Teks 12–24 px dengan `leading-*` pasangannya (`text-sm leading-5`). Jangan menulis nilai ganjil atau arbitrary (`text-[13px]`, `min-h-11`, `rounded-[10px]`, `px-3.5`).
4. **Data jujur.** Data kosong ditampilkan `—`, bukan `0`. Tidak boleh ada data dummy di UI. Kartu sensor tidak menilai kesegaran: tidak ada badge Segar / Dapat dikonsumsi / Busuk dan tidak ada bar rentang hijau-kuning-merah; penilaian itu milik sesi pengujian di halaman Batch. Strip konteks menulis "tidak ada pengujian" bila tidak ada sesi. Live berarti jendela waktu berjalan, bukan perangkat ONLINE. Nilai gas adalah ADC mentah, bukan ppm.
5. **Dua bahasa.** Setiap teks lewat `t()`; kunci baru ditambahkan ke `src/client/i18n/id.json` **dan** `en.json`. Istilah: *chamber* (en) = *ruang deteksi* (id). Waktu ditulis WIB; 24 jam tanpa AM/PM untuk bahasa Indonesia.
6. **Aksesibilitas.** Status selalu ikon/titik + teks. Tombol ikon memakai `aria-label` + `title`. Pilihan memakai `aria-pressed`/`aria-checked`. Dialog modal memakai `<dialog>` + `showModal()` atau pola `useMenu`. Animasi hanya `transform`/`opacity` dengan `motion-safe:`.
7. **Logika di model murni.** Aturan tampilan (badge, urutan, rentang, format) ditaruh di `src/features/chambers/client/*.ts` dan diuji di `test/unit/features/chambers/client/`. Komponen hanya merangkai.
8. **Tata letak halaman.** Setiap halaman v2 memakai lebar penuh shell (tanpa `max-w-*`/`mx-auto`), pembungkus `flex flex-col gap-3`, dan `PageHeader` (`src/components/shell/dashboard/PageHeader.tsx`): judul tepat di bawah logo, subjudul di baris bawahnya, satu aksi di kanan. Jangan menulis kepala halaman sendiri.

## Verifikasi sebelum selesai

1. Buka halaman di browser pada 375, 768, 1280, dan 1536 px. Pastikan `document.documentElement.scrollWidth <= clientWidth`, lalu coba pilih tiap sensor serta tampilan Grafik/Tabel dan Live/Riwayat.
2. Jalankan `npx tsc --noEmit`, `npm run lint`, `npm run test:unit`, dan `npm run check:docs` bila dokumen berubah.
3. Laporkan apa yang diperiksa dan apa yang belum.

## Dokumentasi

Perubahan pola bersama (token, kontrol, breakpoint, komponen, aturan status) dicatat di `handbook/design-system.md`: bagian terkait, indeks sumber §21.2, dan riwayat §21.3. Berkas baru di repo memakai akhir baris LF (`.gitattributes`).
