# Pencatatan dataset E-Sniffer Udang

Istilah pengadaan dan pengujian udang untuk pengumpulan dataset.

## Bahasa domain

**Batch**: Sekumpulan udang dari satu kegiatan pembelian, dengan satu jenis udang dan lokasi pembelian yang sama.

**Lokasi awal**: Tempat keberangkatan sebelum membeli udang, mis. laboratorium. Berbeda dari lokasi pembelian.

**Pembeli**: Orang yang membeli udang pada kegiatan itu; emailnya opsional dan hanya terlihat oleh ADMIN.

**Koreksi**: Perubahan data yang sudah tersimpan. Dicatat beserta nilai lama; alasan koreksi opsional.

**Grup SR/SD**: Pembagian sampel batch berdasarkan penyimpanan suhu ruang (SR) atau suhu dingin (SD). Keduanya diuji menggunakan chamber.

**Tahap pengukuran**: Observasi pada waktu tertentu, misalnya H0 atau H6, yang memiliki pengukuran berat dan suhu udang tersendiri. Suhu diukur per ekor pada sampel grup (acuan 1–10 ekor, di luar itu tetap dicatat dengan peringatan); yang disimpan sebagai suhu tahap adalah rata-ratanya.

**Jumlah udang per tahap**: Banyaknya udang sampel yang diuji pada setiap tahap sebuah grup (acuan 1–10 ekor; nilai lain tetap tersimpan dan hanya diberi peringatan). Ditetapkan sekali saat pengelompokan batch (terpisah untuk SR dan SD) dan dipakai lagi sebagai panjang baris pengukuran suhu tiap tahap.

**Baseline**: Pembacaan udara bersih pada dua menit pertama sesi sebelum pembacaan sampel.

**Caption foto**: Keterangan wajib (maksimal 140 karakter) untuk setiap foto dokumentasi, ditulis dengan format `kegiatan-udang<no>-tahap<no>-sr/sd`, misalnya `suhu-udang1-tahap1-sr`. Kegiatan adalah jenis dokumentasi (mis. `suhu`, `berat`, `visual`), `udang<no>` adalah nomor udang, `tahap<no>` adalah urutan tahap pengukuran, dan akhiran `sr` berarti suhu ruang sedangkan `sd` berarti suhu dingin. Foto tanpa tahap (kondisi awal, pengelompokan) cukup `kegiatan-udang<no>`.

**Lolos kualitas ML**: Data yang memenuhi aturan kelengkapan, konsistensi, waktu, dan kualitas sensor untuk ekspor dataset. Status ini tidak menyatakan tingkat kesegaran udang.

**Indikasi kesegaran**: Perkiraan status segar, dapat dikonsumsi, atau busuk dari pembacaan MQ-137 terhadap tabel ambang referensi. Ini bukan hasil model ML maupun uji laboratorium, dan ambangnya tidak selalu cocok dengan data yang sudah direkam, terutama pada suhu dingin.

## Istilah baku di layar

Satu hal, satu sebutan, di dashboard maupun halaman Kelompok. Acuannya teks dashboard. Pakai kunci i18n yang sudah ada sebelum membuat kunci baru.

| Pakai (id / en) | Jangan | Kunci |
| --- | --- | --- |
| Terendah / Lowest | Minimum, Min | `stats.lowest` |
| Tertinggi / Highest | Maksimum, Maks, Max | `stats.highest` |
| Rata-rata / Average | Mean | `stats.average` |
| Terakhir / Latest | | `stats.latest` |
| Tahap / Stage (pengukuran per waktu, mis. H0) | Sesi, Session | |
| Kelompok / Batch | batch (di teks Indonesia), group (untuk Kelompok di teks Inggris) | |
| Ruang deteksi / Chamber | chamber (di teks Indonesia) | |
| Amonia (NH₃), Hidrogen sulfida (H₂S), Metana (CH₄) | aroma busuk, sulfida, hidrokarbon | `sensor.mq*Gas` |

"Maksimal" dan "Minimal" tetap dipakai untuk batas isian. "Group" tetap dipakai dalam bahasa Inggris untuk grup SR/SD. Di kode, nama `session` tidak berubah.
