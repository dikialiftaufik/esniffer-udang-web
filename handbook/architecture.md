# System Design dan Infrastruktur Teknologi eSniffer

Disusun: 9 November 2026 (WIB). Acuan: kode dan konfigurasi pada workspace saat penyusunan.

Dokumen ini menjelaskan **apa yang digunakan, masalah yang diselesaikan, alasan pilihan tersebut sesuai, cara kerjanya, konsekuensi, alternatif, dan kapan keputusan perlu dievaluasi kembali**. Perbandingan teknologi merupakan penilaian untuk kebutuhan eSniffer, bukan peringkat umum atau hasil benchmark.

## 1. Gambaran sistem

eSniffer adalah aplikasi monitoring sensor e-nose dan pencatatan dataset pengamatan udang. Sistem menerima telemetri dari ESP32, menyimpan data sensor beserta konteks pengamatan, lalu menampilkannya melalui dashboard web. Operator dapat mengelola batch, kelompok sampel, kalibrasi, sesi pengukuran, foto, dan ekspor CSV.

Arsitektur aplikasinya dapat dikategorikan sebagai **monolit modular berbasis Next.js dengan worker ingestion terpisah**. Frontend dan HTTP API berada dalam satu aplikasi Next.js. Worker merupakan proses Node.js tersendiri yang menjaga koneksi MQTT dan menulis data ke PostgreSQL. Keduanya berbagi kode dan database.

Dokumen ini membedakan tiga tingkat bukti:

- **Implementasi kode:** komponen dan perilaku yang ditemukan pada source code.
- **Konfigurasi deployment:** layanan dan koneksi yang didefinisikan dalam Docker Compose, Dockerfile, dan workflow GitHub Actions.
- **Kondisi server aktual:** memerlukan pemeriksaan server; tidak diverifikasi dalam penyusunan dokumen ini.

README mencantumkan domain dashboard produksi `https://e-sniffer.stas-rg.com/`. Firmware yang dianalisis menetapkan broker `mqtt.stas-rg.com:8883`. Kedua keterangan tersebut berasal dari repository, bukan hasil pemeriksaan layanan publik.

### 1.1. Kebutuhan yang membentuk arsitektur

| Kebutuhan                                    | Mengapa penting                                                                                     | Dampak terhadap desain                                                                   |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Sensor harus dapat ditelusuri ke sampel      | Angka sensor tanpa batch, kondisi penyimpanan, alat, dan waktu tidak cukup untuk dataset penelitian | Database menghubungkan telemetri dengan entitas pengamatan melalui relasi dan constraint |
| Alat dapat putus koneksi atau mengirim ulang | Satu pesan dapat diterima lebih dari sekali atau terlambat                                          | MQTT, identitas pesan, deduplikasi, kualitas waktu, dan riwayat assignment               |
| Data baru tetap masuk saat dashboard ditutup | Pengumpulan data merupakan tugas server, bukan aktivitas tab browser                                | Worker ingestion berjalan terpisah dari request web                                      |
| Operator berpindah antara HP dan laptop      | Draf serta kalibrasi harus dapat dilanjutkan dan dilihat bersama                                    | State penting disimpan di server; browser menyinkronkan waktu dan menerima SSE           |
| Data dipakai untuk riwayat dan ekspor        | Grafik terbaru saja tidak cukup untuk reproduksi analisis                                           | Penyimpanan persisten, urutan riwayat, snapshot, dan ekspor terkontrol                   |
| Deployment awal harus dapat dikelola         | Bertambahnya service menambah konfigurasi, pemeliharaan, dan skenario kegagalan                     | Satu repository, satu database utama, dan Compose dengan pemisahan web/worker            |

### 1.2. Dasar penjelasan keputusan

`handbook/architecture.md` memuat ADR usulan awal: satu repository, mempertahankan Next.js, worker terpisah, PostgreSQL, QoS 1 + ACK aplikasi, snapshot assignment, dan akun lokal. Dokumen itu masih berstatus usulan dan memuat baseline versi/perilaku lama. Karena itu, alasan awal dapat dirujuk, tetapi status implementasi dan versi di dokumen ini mengikuti kode sekarang.

`handbook/architecture.md` dan `15-sinkronisasi-waktu-kalibrasi.md` menjelaskan masalah serta keputusan lanjutan mengenai draf, kalibrasi, jam server, dan SSE. Perbandingan PostgreSQL dengan MySQL/MongoDB/SQLite dan alternatif lain di bawah adalah **analisis teknis penyusun**, bukan bukti bahwa tim pernah melakukan evaluasi formal terhadap semuanya. Data jumlah pengguna, anggaran, benchmark kapasitas, dan catatan persetujuan historis tidak tersedia sebagai dasar keputusan pada analisis ini.

## 2. Diagram arsitektur utama

```mermaid
flowchart LR
    subgraph Lapangan[Perangkat di lapangan]
        S["DHT22 dan sensor gas\nMQ-137, MQ-136, MQ-4"]
        E["ESP32-S3\nFirmware Arduino C++"]
        N["Layar Nextion\nTampilan lokal"]
        S --> E
        E --> N
    end

    U["Operator / peneliti\nBrowser HP atau laptop"]

    subgraph Server[Komponen server sesuai konfigurasi repository]
        P["Nginx\nReverse proxy dan HTTPS"]
        W["Next.js\nHalaman web dan API v1"]
        M["Eclipse Mosquitto\nBroker MQTT"]
        I["Worker Node.js\nValidasi dan ingestion"]
        D[("PostgreSQL\nSensor dan data pengamatan")]
        F[("Volume uploads\nFile foto")]
        P -->|HTTP internal| W
        M -->|Telemetry dan status| I
        I -->|ACK aplikasi| M
        I -->|Prisma dan pg| D
        W <-->|Prisma dan pg| D
        W <-->|Baca dan tulis file| F
    end

    E -->|Wi-Fi dan MQTTS 8883| M
    M -->|ACK melalui MQTTS| E
    U -->|HTTPS 443| P
    P -->|Halaman, JSON, SSE, CSV| U
```

Browser membaca sensor melalui API Next.js. Koneksi MQTT telemetri dijalankan oleh worker. Next.js juga mempunyai integrasi MQTT administratif opsional untuk provisioning akun perangkat.

## 3. Teknologi yang digunakan

Versi berikut adalah deklarasi package atau tag image dalam repository. Rentang versi bertanda `^` mengikuti resolusi lockfile; tabel ini tidak menyatakan versi yang sedang berjalan di server.

| Lapisan            | Teknologi / versi deklaratif                           | Fungsi                                                        |
| ------------------ | ------------------------------------------------------ | ------------------------------------------------------------- |
| Bahasa aplikasi    | TypeScript 5                                           | Frontend, API, worker, dan kontrak data bersama               |
| Framework web      | Next.js 16.3.8, App Router                             | Routing halaman, rendering web, dan HTTP route handlers       |
| UI                 | React dan React DOM 19.2.8                             | Komponen dashboard, form, dan state antarmuka                 |
| Styling            | Tailwind CSS 4 dan CSS                                 | Styling halaman serta komponen                                |
| Grafik             | Recharts `^3.10.1`                                     | Visualisasi deret waktu sensor                                |
| Runtime server     | Node.js 22, image `node:22-bookworm-slim`              | Menjalankan web, worker, dan tooling migrasi                  |
| Database           | PostgreSQL, image produksi `postgres:15-bookworm`      | Penyimpanan relasional, telemetri, dan JSONB                  |
| ORM dan migrasi    | Prisma Client / CLI 7.10.0                             | Akses model data dan perubahan schema                         |
| Driver database    | `@prisma/adapter-pg` 7.10.0 dan `pg` `^8.23.0`         | Koneksi PostgreSQL dengan connection pool                     |
| Broker IoT         | Eclipse Mosquitto 2                                    | Distribusi pesan telemetry, status, dan ACK                   |
| MQTT client server | MQTT.js, package `mqtt` `^5.16.0`                      | Koneksi MQTT worker dan administrasi broker                   |
| Pembaruan browser  | SSE / EventSource dan Fetch API                        | Streaming pembacaan baru dan polling REST                     |
| Integritas payload | `canonicalize` `^5.1.0`, SHA-256                       | Canonical JSON dan deteksi duplikasi/konflik pesan            |
| Autentikasi        | Implementasi lokal berbasis `node:crypto`              | Hash password scrypt, token sesi opaque, HMAC CSRF            |
| Penyimpanan foto   | Filesystem dan Docker named volume                     | Berkas foto di `public/uploads`; metadata di PostgreSQL       |
| Reverse proxy      | Nginx, image `nginx:1.28-alpine`                       | Terminasi HTTPS, forwarding request, dan rate limiting        |
| Packaging          | Docker multi-stage build dan Docker Compose            | Image aplikasi, isolasi service, network, volume, dan secrets |
| CI/CD              | GitHub Actions, Docker Buildx, GHCR, SSH               | Validasi, build image, publikasi image, dan jalur deploy VPS  |
| Pengujian          | `node:test`, Puppeteer Core `^25.12.0`                 | Unit, integrasi DB/API, MQTT, HTTP, dan browser sesuai suite  |
| Pemeriksaan kode   | ESLint 9 dan TypeScript                                | Lint serta pemeriksaan tipe                                   |
| Perangkat          | ESP32-S3, Arduino C++, Nextion                         | Pembacaan sensor, pengiriman MQTT, dan tampilan alat          |
| Library firmware   | WiFi, WiFiClientSecure, arduino-mqtt, ArduinoJson, DHT | Jaringan, TLS, serialisasi pesan, dan pembacaan DHT22         |

### 3.1. Mengapa PostgreSQL menjadi database utama?

**Konteks dan pilihan.** eSniffer menyimpan dua jenis data yang harus dapat dihubungkan: pembacaan sensor berurutan dan data operasional seperti akun, batch, kelompok, sesi, kalibrasi, serta foto. PostgreSQL digunakan sebagai sumber data utama untuk keduanya. Alasan awal mengenai riwayat, constraint, transaksi, dan query rentang tercatat pada ADR-004 rancangan teknis lama; penjelasan berikut menghubungkannya dengan implementasi sekarang.

**Alasan yang sesuai kebutuhan eSniffer:**

1. **Hubungan antarentitas perlu dijaga.** Foreign key mencegah reading merujuk perangkat yang tidak ada; unique constraint mencegah identitas pesan disimpan berulang; CHECK menjaga konsistensi nilai dan kualitas sensor. Ini menjaga integritas juga ketika web dan worker menulis bersamaan. PostgreSQL menyediakan mekanisme tersebut pada lapisan database. [Referensi constraint PostgreSQL 15](https://www.postgresql.org/docs/15/ddl-constraints.html).
2. **Beberapa perubahan harus berhasil sebagai satu kesatuan.** `src/worker/storage.ts` menggabungkan insert reading dan alokasi urutan riwayat dalam transaksi. Jika gagal, keduanya dibatalkan sehingga nomor urutan tidak maju untuk insert yang gagal. Transaksi memberi batas commit yang dapat dipakai worker sebelum mengirim ACK penerimaan. [Referensi transaksi PostgreSQL 15](https://www.postgresql.org/docs/15/tutorial-transactions.html).
3. **Penempatan alat mempunyai aturan waktu.** Migrasi awal benar-benar menggunakan `btree_gist`, `tstzrange`, dan exclusion constraint agar rentang assignment untuk perangkat yang sama tidak tumpang tindih. Inilah kecocokan PostgreSQL yang konkret pada proyek ini, selain dukungan SQL umum. [Referensi range dan exclusion constraint](https://www.postgresql.org/docs/15/rangetypes.html).
4. **Payload fleksibel tetap diperlukan di samping kolom terstruktur.** Nilai sensor utama disimpan sebagai kolom yang dapat difilter/agregasi; `rawPayload`, langkah kalibrasi, dan draf menggunakan JSONB. Tidak diperlukan database dokumen kedua hanya untuk menampung bagian data yang bentuknya fleksibel. JSONB mendukung pengolahan JSON, tetapi tidak mempertahankan whitespace, urutan key, atau representasi byte asli. [Referensi JSONB PostgreSQL 15](https://www.postgresql.org/docs/15/datatype-json.html).
5. **Analisis membutuhkan konteks relasional.** Ekspor dan pemeriksaan kualitas perlu menghubungkan reading ke alat, chamber, batch, sesi, dan kondisi penyimpanan. Menyimpan konteks tersebut pada satu database mengurangi kebutuhan sinkronisasi antarpenyimpanan. Ini merupakan analisis terhadap schema dan query proyek, bukan klaim performa terhadap database lain.

**Contoh konkret:** saat alat pindah dari CH-01 ke CH-02 pada pukul 10.00, paket yang diukur pukul 09.59 tetapi baru diterima 10.02 tetap harus dicatat sebagai data CH-01. Riwayat assignment dan snapshot pada reading mendukung kebutuhan tersebut. Memakai lokasi alat terkini saja akan mengubah konteks data lama.

**Perbandingan alternatif untuk konteks proyek ini:**

| Alternatif                                                                    | Kapan masuk akal                                                                                | Pertimbangan terhadap pilihan eSniffer                                                                                                                                                                                                                                                                                                                                                                    |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **PostgreSQL**                                                                | Relasi operasional dan telemetri perlu diperiksa bersama, termasuk aturan rentang waktu         | Sudah digunakan oleh schema, migrasi, query, dan tes; menghindari penulisan ulang mekanisme yang berjalan                                                                                                                                                                                                                                                                                                 |
| **MySQL / InnoDB**                                                            | Tim/infrastruktur sudah menggunakan MySQL dan menginginkan database relasional                  | Alternatif layak; InnoDB mempunyai transaksi ACID dan row-level locking. Alasan mempertahankan PostgreSQL ialah pemakaian `tstzrange`, exclusion constraint, JSONB, dan SQL PostgreSQL pada proyek yang perlu disesuaikan jika pindah. Tidak ada benchmark yang membuktikan PostgreSQL lebih cepat untuk eSniffer. [Dokumentasi InnoDB](https://dev.mysql.com/doc/refman/8.4/en/innodb-introduction.html) |
| **MongoDB**                                                                   | Model akses lebih cocok mengambil satu dokumen/agregat dengan struktur fleksibel                | MongoDB mendukung transaksi multi-document; transaksi bukan alasan untuk menyatakan MongoDB tidak mampu. Untuk schema eSniffer yang banyak relasi, perpindahan memerlukan keputusan embedding/referencing dan penegakan konsistensi lintas dokumen yang berbeda. [Dokumentasi transaksi MongoDB](https://www.mongodb.com/docs/manual/core/transactions/)                                                  |
| **SQLite**                                                                    | Prototipe lokal, aplikasi mandiri, atau penyimpanan pada perangkat dengan konfigurasi sederhana | SQLite dapat melayani banyak pembaca, tetapi satu penulis pada satu waktu per file. Web dan worker eSniffer menulis ke penyimpanan bersama; model database server lebih sesuai untuk arah deployment ini. Belum ada pengujian yang menyatakan SQLite pasti gagal pada beban eSniffer saat ini. [Panduan pemilihan SQLite](https://www.sqlite.org/whentouse.html)                                          |
| **Database/extension khusus time-series**, misalnya InfluxDB atau TimescaleDB | Volume telemetri, retensi, dan agregasi menjadi faktor dominan                                  | Layak dievaluasi setelah bottleneck terukur. Penggunaan storage terpisah menambah pemetaan konteks dan pemulihan dua sistem; extension PostgreSQL mempunyai konsekuensi instalasi/migrasi tersendiri. Ini alternatif pengembangan, belum diimplementasikan atau dibandingkan melalui benchmark                                                                                                            |
| **Prometheus**                                                                | Metrik kesehatan sistem dan alert operasional                                                   | Perannya berbeda dari database transaksi batch/sesi. Dokumentasi Prometheus sendiri membatasi kesesuaian untuk kebutuhan kelengkapan data yang mutlak. Analisis untuk eSniffer: gunakan database transaksi untuk jejak setiap pesan dan konteks sampel; Prometheus tetap dapat menjadi alat monitoring tambahan. [Batas penggunaan Prometheus](https://prometheus.io/docs/introduction/overview/)         |

**Konsekuensi dan batas.** PostgreSQL membutuhkan pengelolaan backup, vacuum, index, koneksi, disk, serta migrasi. Index dan penyimpanan payload menambah biaya setiap insert. Satu database juga menjadi titik ketergantungan bersama: jika DB gagal, web dan ingestion sama-sama terdampak. Implementasi saat ini mengunci satu baris watermark saat mengalokasikan urutan; ini menjaga konsistensi tetapi dapat menjadi titik antrean saat ingestion meningkat. Mekanisme row locking didokumentasikan pada [PostgreSQL explicit locking](https://www.postgresql.org/docs/15/explicit-locking.html).

**Kapan ditinjau ulang.** Evaluasi ketika laju data, waktu query/ekspor, ukuran index, lock wait, atau waktu backup/restore tidak memenuhi sasaran yang disepakati. Ukur dahulu, lalu pertimbangkan query/index, retensi, partisi, agregasi, atau extension/storage time-series sesuai hasilnya. Angka ambang kapasitas belum dapat ditetapkan tanpa profil beban dan target layanan.

### 3.2. Mengapa Next.js, React, TypeScript, dan worker Node.js terpisah?

**Pilihan dan alasan awal.** ADR-001 sampai ADR-003 mempertahankan satu repository dan aplikasi Next.js yang sudah ada, lalu memisahkan proses MQTT. Ini mengurangi perubahan UI dan memungkinkan kontrak pada `src/shared/` digunakan oleh web serta worker.

**Mengapa sesuai.** Halaman, form, autentikasi, dan HTTP API berada dalam satu aplikasi, sehingga perubahan fitur batch tidak harus dikoordinasikan antara frontend dan backend yang dirilis terpisah. TypeScript membantu memeriksa kesesuaian tipe data sepanjang kode web/worker. Koneksi MQTT berumur panjang ditempatkan pada daemon Node.js supaya tidak bergantung pada kapan suatu route dipanggil, browser dibuka, atau proses web berganti saat deploy.

**Alternatif dan konsekuensi.** React SPA dengan Express/NestJS, atau backend Python seperti FastAPI/Django, tetap mungkin. Memisahkannya dapat berguna jika lifecycle rilis, kebutuhan komputasi, atau tim backend berbeda; untuk kode sekarang, hal itu menambah kontrak dan konfigurasi deployment. Satu stack TypeScript mengurangi perpindahan bahasa, tetapi tidak menghapus kebutuhan validasi runtime: tipe TypeScript tidak menjamin JSON dari jaringan benar. Perhitungan ML berat kelak dapat ditempatkan pada service khusus tanpa memindahkan seluruh aplikasi.

**Batas pemisahan.** Web dan worker dapat direstart terpisah, tetapi masih menggunakan image, modul bersama, dan database yang sama. Kegagalan database tetap memengaruhi keduanya; struktur ini bukan isolasi penuh ala microservices. Menambah service baru masuk akal ketika ada kebutuhan kepemilikan, penskalaan, atau fault isolation yang terukur.

### 3.3. Mengapa Prisma bersama SQL langsung?

**Konteks dan pilihan.** Banyak operasi bersifat CRUD relasional, sementara sebagian aturan membutuhkan kemampuan PostgreSQL yang khusus. Schema Prisma menjadi definisi model untuk client bertipe dan artefak migrasi; kode tetap memakai SQL langsung untuk watermark, agregasi, lock, serta operasi domain tertentu.

**Alasan.** Satu model membantu menyelaraskan nama field dan relasi pada banyak endpoint. Migrasi membuat perubahan database dapat direview dan diterapkan berurutan. SQL manual tetap diperlukan untuk exclusion constraint, CHECK tertentu, trigger, dan query yang tidak cukup diwakili abstraksi ORM. Buktinya terlihat pada `prisma/migrations/20260930_init/migration.sql`, `src/server/db/client.ts`, dan `src/features/batches/server/backfill.ts`.

**Alternatif dan konsekuensi.** Memakai `pg` saja memberi kendali SQL langsung, tetapi tim harus mengelola pemetaan hasil dan konsistensi model dengan pendekatan lain. ORM lain juga layak; belum ada pembandingan di proyek. Prisma menambah langkah generate/build dan ketergantungan pada toolchain-nya. Query bertipe tidak otomatis efisien, dan migrasi yang lolos generate belum tentu aman terhadap data aktual.

**Kapan ditinjau ulang.** Ketika query penting sulit dioptimalkan, overhead terukur menghambat, atau kebutuhan database tidak tercakup, gunakan SQL terparameterisasi pada batas yang tepat dan uji integritasnya. Mengganti seluruh ORM perlu manfaat yang melebihi biaya perubahan schema, migrasi, dan pemanggilnya.

### 3.4. Mengapa MQTT, Mosquitto, QoS 1, dan ACK aplikasi?

**Kebutuhan dan pilihan.** Alat mengirim sensor dan status secara berulang; server mengirim konfirmasi pemrosesan kembali. MQTT menyediakan komunikasi publish/subscribe melalui broker sehingga alamat penerima ingestion tidak perlu ditanam sebagai endpoint HTTP di setiap operasi firmware. Sifat transport ringan untuk perangkat terbatas sesuai tujuan protokol MQTT. [Penjelasan resmi MQTT](https://mqtt.org/).

**Mengapa Mosquitto.** Broker ini sudah menyediakan konfigurasi topik, TLS, ACL, persistence, dan administrasi yang dipakai deployment. Kecocokannya pada eSniffer adalah fungsi broker yang dibutuhkan dapat dijalankan sebagai satu service Compose. EMQX, broker terkelola, atau produk lain layak jika kebutuhan cluster dan operasi berubah; tidak ada hasil benchmark proyek yang mendasari klaim keunggulan throughput Mosquitto.

**Mengapa QoS 1 disertai deduplikasi.** QoS 0 memungkinkan kehilangan tanpa konfirmasi protokol. QoS 1 mengizinkan pengiriman ulang sehingga penerima harus siap menghadapi duplikat. QoS 2 memperketat pertukaran pada lapisan MQTT, tetapi tidak membuat transaksi database aplikasi ikut berhasil secara otomatis. Penjelasan tingkat QoS tersedia pada [manual MQTT Mosquitto](https://mosquitto.org/man/mqtt-7.html).

**Mengapa ACK tambahan.** PUBACK broker dan `accepted` dari worker menjawab dua hal berbeda. Yang pertama mengonfirmasi tahap protokol, sedangkan yang kedua dikirim setelah transaksi penyimpanan berhasil. Jika commit berhasil tetapi ACK aplikasi hilang, firmware dapat mengirim `messageId` yang sama; worker mengenali row tersimpan dan menjawab `duplicate`. Hash canonical membedakan pengiriman ulang identik dari penggunaan ID sama dengan isi berbeda. Hash tersebut merupakan pemeriksaan integritas isi untuk deduplikasi, bukan tanda tangan identitas perangkat.

**Alternatif dan batas.** HTTP POST berkala dapat digunakan dengan idempotency key dan retry yang benar; MQTT dipertahankan karena alur publish/subscribe, status/LWT, dan firmware sudah dibangun untuknya. Broker menambah satu service yang harus dikelola. ACK aplikasi tidak menjamin semua sampel selamat dari putus listrik: antrean worker dan pending payload firmware masih dalam memori. Menambah durabilitas alat atau antrean terpisah perlu dilakukan jika target kehilangan data menuntutnya.

### 3.5. Mengapa SSE dengan polling cadangan?

**Kebutuhan dan pilihan.** Dashboard terutama menerima pembaruan dari server; perintah pengguna tetap dapat dikirim dengan HTTP. SSE menyediakan aliran satu arah lewat koneksi HTTP dan dibaca menggunakan EventSource, sesuai pola ini. WebSocket lebih relevan ketika dibutuhkan komunikasi dua arah terus-menerus; MQTT langsung ke browser akan menambah konfigurasi akses broker dan otorisasi topik. [Cara kerja SSE](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events).

**Alasan lanjutan yang terdokumentasi.** Rancangan awal memilih polling. Dokumen perbaikan kalibrasi kemudian mencatat keterlambatan sinkronisasi antarperangkat dan perbedaan jam. Implementasi sekarang menambah SSE serta acuan jam server supaya perubahan kalibrasi terlihat lebih cepat dan hitungan tidak mengikuti selisih jam HP/laptop.

**Konsekuensi.** Streaming mengurangi kebutuhan browser meminta setiap pembaruan, tetapi sumber event saat ini tetap berupa polling database per koneksi. Karena itu, SSE belum menghilangkan beban polling di server. Polling REST tetap membantu rekonsiliasi status dan memberi fallback ketika stream putus. Proxy harus meneruskan stream tanpa buffering dan koneksi harus ditutup saat browser pergi atau server shutdown.

**Kapan ditinjau ulang.** Ketika jumlah koneksi, konsumsi pool DB, atau frekuensi query menjadi masalah, pertimbangkan fan-out event terpusat. WebSocket baru dipilih jika pola komunikasi memerlukannya; mengganti transport saja tidak mengatasi polling DB per klien.

### 3.6. Mengapa Tailwind, Recharts, dan state React?

| Pilihan                         | Alasan sesuai implementasi sekarang                                                                                      | Alternatif dan konsekuensi                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tailwind CSS                    | Form dan komponen dashboard memakai utility yang sama untuk styling responsif                                            | CSS Modules atau library komponen dapat digunakan. Utility memudahkan perubahan lokal, tetapi class yang berulang perlu dirapikan menjadi komponen agar tampilan konsisten                                                                                                                                                                                                                                                                                                                                    |
| Recharts                        | Grafik sensor dibangun sebagai bagian dari komponen React, dengan kebutuhan deret waktu dan tooltip yang sudah terlayani | Chart.js, ECharts, atau rendering khusus perlu dibandingkan jika jumlah titik/interaksi meningkat. Library grafik tidak menghilangkan biaya rendering; grafik memakai data 0,5 dtk dengan decimation M4 per kolom piksel sehingga baris yang digambar ≤ ±8 baris per kolom piksel (pertama, terakhir, min/maks tiap sensor) plus penanda gap di semua rentang; deret baris semua-null diringkas jadi satu baris null. Bila render masih terlalu berat, pilihannya decimation inkremental atau renderer canvas |
| React state, context, dan hooks | State UI serta akses auth/data dapat dikelola oleh modul yang ada                                                        | Redux/Zustand atau cache server-state dapat berguna ketika koordinasi state makin rumit. Tidak menambahnya sekarang mengurangi dependency, tetapi invalidasi dan pemanggilan ulang data masih menjadi tanggung jawab kode aplikasi                                                                                                                                                                                                                                                                            |

Ini adalah penjelasan kecocokan terhadap kode yang ada. Tidak ditemukan catatan evaluasi formal yang menyatakan tim telah membandingkan setiap alternatif UI tersebut.

## 4. Pembagian komponen aplikasi

| Komponen / direktori          | Tanggung jawab                                                                                       |
| ----------------------------- | ---------------------------------------------------------------------------------------------------- |
| `src/app/`                    | Adapter routing halaman dan route handler tipis (`withRoute`); URL publik dipertahankan              |
| `src/features/batches/`       | Halaman + slice `batch`, `group`, `session`, `calibration`, `photo`, `draft`, `dataset` (masing-masing dengan `server/`), model wizard, hook |
| `src/features/chambers/`      | Landing/dashboard + slice `monitoring`, `history`, `admin`                                            |
| `src/features/auth/`          | `client/AuthProvider.tsx` (satu-satunya impor lintas fitur) dan `pages/LoginPage.tsx`                  |
| `src/features/devices/`       | Service perangkat, assignment, dan daftar reading                                                     |
| `src/features/notifications/` | NotificationBell, service notifikasi, dan serializer server                                           |
| `src/components/`             | `shell/` (AppHeader, Nav, UserMenu, Footer) dan `ui/` primitive lintas fitur                          |
| `src/client/`                 | Sinkronisasi jam browser dan hook server-now                                                          |
| `src/server/`                 | `http/` (handler, response, error, validasi, pagination), `export/`, `ingest/`, auth/CSRF, Prisma/pool, logging, runtime, MQTT admin |
| `src/shared/`                 | `telemetry/`, `time/`, `dataset/`, `calibration/` — murni tanpa secret atau Node builtin             |
| `src/worker/`                 | Bootstrap, daemon MQTT, pipeline, persistence, health dan stability sweep                             |
| `prisma/`                     | Schema database, migration SQL historis dan seed                                                      |
| `firmware/`                   | Sketch ESP32 yang aman dibagikan serta template konfigurasi lokal                                     |
| `deploy/`, `docker/`          | Operasi produksi dan konfigurasi broker; secret/data nyata tidak dilacak                              |
| `handbook/`                   | Panduan bersama yang dibutuhkan dari fresh clone, termasuk `structure.md` dan ADR                     |

Alur dependensi: `UI → route adapter (withRoute) → service fitur/infrastruktur server → Prisma → PostgreSQL`; ingestion: `MQTT → worker → shared/server → Prisma → PostgreSQL`. `src/worker/index.ts` hanya bootstrap; test mengimpor `src/worker/daemon.ts`. `requireAuth`/CSRF dideklarasikan di route, bukan di service. Pembuatan sesi grup berada di `src/features/batches/group/server/sessions.ts` dengan helper model di `src/features/batches/server/sessions.ts`. Detail penempatan berkas ada di [structure.md](structure.md).

Halaman detail menggunakan `useBatchDetail`, `useBatchCalibration`, `useBatchPhotos`, dan `useStageLifecycle`, dengan panel foto dan grup/kalibrasi terpisah. Ambil data (`useStageCapture` → `useWizardTesting` → `useSessionModal`) dan Edit tahap (`useSessionEdit`) adalah halaman sendiri. Wizard memisahkan pemetaan nilai form serta autosave draf. Dashboard chamber v2 (`src/app/(dashboard)/`, `src/features/chambers/components/dashboard/`) memakai satu jendela waktu (`useDashboardState` + `resolveWindow`) untuk kartu, tile, grafik, dan tabel; tabel riwayat memakai `useHistoryTable` (jendela dan snapshot ekspor dibekukan bersama).

Native Node type stripping tidak mengubah alias tsconfig. Import untuk worker, CLI, seed, route yang diuji langsung dan seluruh dependency transitifnya menggunakan relative path `.ts`. Browser tidak boleh mengimpor modul server, bahkan melalui modul perantara; `npm run check:structure` memeriksa batas ini.

Modul yang masih di atas anggaran dicatat di `scripts/checks/size-allowlist.json` dengan alasan, pemilik, dan tanggal review: komponen UI besar (`CreateChamberModal`, `NewBatchPage`), hook orkestrasi (`useBatchDetail`, `useBatchCalibration`), model wizard, dan `daemon.ts` (lifecycle koneksi/antrean MQTT; pipeline, config, storage, health sudah terpisah). Pemecahan memerlukan test perilaku tersendiri dan dicatat sebagai tindak lanjut ADR 0001, bukan alasan mengubah perilaku perangkat atau penelitian.

Arsip pribadi/historis berada di `.local/`; README/handbook tidak membutuhkan folder lama `docs/` atau `diki/`. Sebelum anggota tim menerima commit penghapusan tracking, cadangkan catatan lokal pada folder tersebut. [Aturan kontribusi](../CONTRIBUTING.md) menjelaskan penempatan perubahan berikutnya.

## 5. Alur data sensor

```mermaid
sequenceDiagram
    participant E as ESP32
    participant M as Mosquitto
    participant I as Worker
    participant D as PostgreSQL
    participant W as Next.js API
    participant B as Browser

    B->>W: Buka dashboard dan EventSource chamber
    E->>M: Publish telemetry JSON, QoS 1
    M->>I: Deliver telemetry
    I->>I: Validasi schema, identitas, kualitas sensor, dan waktu
    I->>D: Cari device, assignment, dan pesan yang sudah tersimpan
    I->>D: Transaksi insert reading dan alokasi historySequence
    D-->>I: Commit berhasil
    I->>M: Publish application ACK accepted
    M-->>E: ACK berisi message_id dan reading_id
    loop Selama stream aktif
        W->>D: Ambil reading sesudah cursor, jeda cek 500 ms
        D-->>W: Reading baru
        W-->>B: SSE event tick
    end
```

Urutan di atas menggambarkan pesan baru dengan waktu yang dapat ditentukan. Cabang duplikat, penolakan, dan waktu tidak diketahui ditangani terpisah oleh pipeline.

1. Firmware membaca DHT22 untuk suhu/kelembapan dan ADC sensor MQ untuk data gas. Nilai gas yang dikirim ke web adalah **raw ADC**, sedangkan firmware mempunyai perhitungan ppm untuk tampilan lokal Nextion.
2. Firmware mengirim JSON ke `esniffer/v1/devices/{deviceId}/telemetry`. Target interval telemetry pada sketch adalah 500 ms; pembacaan DHT22 dilakukan setiap 2 detik. Laju aktual juga dipengaruhi koneksi dan penantian ACK.
3. Worker berlangganan topik telemetry dan status menggunakan QoS 1. Antrean dalam memori membatasi jumlah pekerjaan dan concurrency.
4. Pipeline memeriksa struktur payload, konsistensi identitas, hash canonical payload, status perangkat, kualitas sensor, waktu pengukuran, dan assignment chamber pada waktu pengukuran.
5. Pesan baru disimpan melalui transaksi database. Untuk waktu yang diketahui, alokasi `historySequence` dan insert reading dilakukan dalam transaksi yang sama.
6. ACK aplikasi berstatus `accepted` diterbitkan setelah commit. Status lain mencakup `duplicate`, `rejected`, dan `accepted_unresolved_time`.
7. Next.js membaca PostgreSQL untuk endpoint latest, history, series, summary (statistik rentang), ekspor, dan stream SSE. Browser memperbarui kartu sensor serta grafik.

### Kolom evaluasi di CSV

Ekspor chamber dan ekspor tahap pengujian memuat kolom untuk menilai pengiriman data. Kolom disusun untuk dibaca manusia (waktu, nilai sensor, lalu data teknis), jadi skrip harus membaca menurut **nama** kolom, bukan posisi. Urutannya didefinisikan di `src/server/export/csv.ts`.

- `latency_ms` = `received_at − measured_at`. `received_at` dicatat worker saat pesan mulai diproses, sebelum commit database. Akurasinya bergantung pada jam alat (NTP) dan ketelitian `measured_at` dari firmware; nilai negatif menandakan jam tidak sinkron.
- `sample_uptime_ms` = milidetik sejak alat menyala menurut firmware. Selisih antar baris hanya bermakna untuk `boot_id` yang sama (awalan `message_id`).
- Angka setelah titik dua pada `message_id` adalah nomor urut. Lompatan menandakan data yang tidak tersimpan atau berada di luar rentang ekspor.

### Kanal komunikasi

| Kanal                    | Arah                    | Peran                                                 |
| ------------------------ | ----------------------- | ----------------------------------------------------- |
| `.../telemetry`          | ESP32 → broker → worker | Pengiriman nilai sensor dan metadata pengukuran       |
| `.../status`             | ESP32 / broker → worker | Connect, heartbeat, dan Last Will and Testament       |
| `.../ack`                | Worker → broker → ESP32 | Konfirmasi hasil pemrosesan pada lapisan aplikasi     |
| HTTPS REST `/api/v1/...` | Browser ↔ Next.js       | Operasi data, pembacaan dashboard, dan ekspor         |
| SSE chamber              | Next.js → browser       | Pembacaan baru; server mengecek DB dengan jeda 500 ms |
| SSE kalibrasi batch      | Next.js → browser       | Sinkronisasi status kalibrasi; jeda cek DB 1 detik    |

SSE chamber mempunyai heartbeat 15 detik dan cursor `historySequence`. Hook browser mencoba menyambung ulang setelah koneksi gagal. Kedua stream (chamber dan kalibrasi batch) ditutup saat `pagehide` dan disambung lagi saat `pageshow` dari bfcache: halaman yang disimpan bfcache tidak di-unmount React, jadi tanpa itu koneksinya tetap terbuka dan menghabiskan batas 6 koneksi per host Chrome (HTTP/1.1). Polling latest tetap berjalan untuk status/freshness, melambat menjadi sekitar 5 detik saat SSE aktif, dan memakai interval awal 500 ms ketika SSE tidak aktif. Error memicu backoff; tab tersembunyi memperlambat polling. Kedua poll (SSE dan latest) menghitung jeda dari **awal putaran**: sisa waktu = interval − durasi query, sehingga query DB yang lambat tidak lagi menambah selang (dulu poll 0,5 dtk bisa efektif menjadi ~1 dtk). Ringkasan rentang dan konteks batch (`usePolledData`) berhenti polling selama tab tersembunyi dan langsung mengambil sekali saat tab terlihat lagi. Summary, series, dan halaman riwayat berjalan dalam satu transaksi dengan `SET LOCAL statement_timeout = '15s'` (`src/server/db/query-timeout.ts`); kueri yang lebih lama dibatalkan Postgres dan dijawab 503 `QUERY_TIMEOUT`, sehingga kartu, grafik, dan tabel menampilkan state galat + "Coba lagi". Grafik memuat penuh series 0,5 dtk saat chamber/rentang/jendela berubah, lalu dalam mode live hanya mengambil baris baru sejak ujung buffer setiap 10 detik (tumpang tindih 5 detik) dan menempelkan tick SSE di antaranya. Interval tersebut merupakan konfigurasi loop, bukan jaminan latensi ujung ke ujung.

## 6. Desain data

PostgreSQL menjadi sumber data bersama untuk web dan worker. Tabel `sensor_readings` menyimpan deret waktu; tabel relasional lain menyediakan konteks pengambilan sampel dan operator.

```mermaid
erDiagram
    USER ||--o{ AUTH_SESSION : mempunyai
    USER ||--o{ COLLECTION_BATCH : mencatat
    COLLECTION_BATCH ||--o{ SAMPLE_GROUP : berisi
    SAMPLE_GROUP ||--o{ MEASUREMENT_SESSION : diamati_dalam
    COLLECTION_BATCH ||--o{ BATCH_PHOTO : didokumentasikan
    SAMPLE_GROUP ||--o| GROUP_CALIBRATION : mempunyai
    COLLECTION_BATCH ||--o{ BATCH_SHRIMP_MEASUREMENT : diukur_per_ekor
    MEASUREMENT_SESSION ||--o{ SESSION_SHRIMP_MEASUREMENT : diukur_per_ekor
    COLLECTION_BATCH ||--o{ BATCH_REVISION : dikoreksi
    USER ||--o{ BATCH_DRAFT : menyimpan
    DEVICE ||--o{ DEVICE_ASSIGNMENT : ditempatkan
    CHAMBER ||--o{ DEVICE_ASSIGNMENT : menerima
    DEVICE ||--o{ SENSOR_READING : menghasilkan
    CHAMBER o|--o{ SENSOR_READING : konteks_lokasi
    MEASUREMENT_SESSION o|--o{ SENSOR_READING : konteks_pengamatan
    DEVICE ||--o{ DEVICE_TIME_REFERENCE : acuan_waktu
    USER ||--o{ NOTIFICATION : menerima
```

Diagram menampilkan relasi utama; foreign key tambahan dan aturan penghapusan mengikuti `prisma/schema.prisma` serta migrasi SQL.

| Kelompok data          | Model utama                                                 | Isi                                                                            |
| ---------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Identitas dan akses    | `User`, `AuthSession`                                       | Akun, role ADMIN/VIEWER, hash sesi, kedaluwarsa, perangkat login, dan operator |
| Alat dan chamber       | `Device`, `Chamber`, `DeviceAssignment`                     | Identitas alat, status koneksi, dan penempatan alat dengan rentang waktu       |
| Telemetri              | `SensorReading`, `DeviceTimeReference`                      | Nilai sensor, kualitas nilai/waktu, payload JSONB, hash, dan provenance        |
| Pengumpulan dataset    | `CollectionBatch`, `SampleGroup`, `MeasurementSession`      | Asal sampel, kondisi penyimpanan, timepoint, pengukuran, dan hasil pencatatan  |
| Data per udang         | `BatchShrimpMeasurement`, `SessionShrimpMeasurement`        | Suhu, panjang, dan temuan visual per ekor saat pembelian; suhu per ekor tiap sesi |
| Jejak koreksi          | `BatchRevision`                                             | Nilai lama dan baru, alasan, serta operator setiap koreksi                     |
| State lintas perangkat | `GroupCalibration`, `BatchDraft`                            | Langkah kalibrasi, waktu mulai absolut, isian draf, dan versi                  |
| Dokumentasi            | `BatchPhoto`                                                | Path foto, caption, dan keterkaitan batch/grup/sesi                            |
| Operasional            | `Notification`, `IngestOutcome`, `HistorySequenceWatermark` | Notifikasi, agregat hasil ingestion per jam, dan urutan riwayat                |

Prinsip integritas data yang terlihat pada implementasi:

- Kombinasi `deviceId + messageId` unik. Pesan dengan identitas dan hash sama diperlakukan sebagai duplikat; isi berbeda untuk identitas sama menghasilkan konflik.
- Nilai sensor mempunyai kualitas `OK`, `SENSOR_ERROR`, `OUT_OF_RANGE`, atau `MISSING`. Nilai bermasalah dapat disimpan sebagai `null` dengan status kualitasnya.
- Kualitas waktu dibedakan menjadi `SYNCED`, `RECONSTRUCTED`, dan `UNKNOWN`. Data dengan waktu UNKNOWN tetap dapat disimpan, tetapi tidak masuk alur latest/history/stream normal yang mensyaratkan waktu terpetakan.
- Timestamp disimpan sebagai instant UTC; tampilan dan input operator menggunakan WIB, `Asia/Jakarta`.
- Riwayat menggunakan urutan dan snapshot untuk menjaga konsistensi pagination/ekspor. Index mencakup chamber/device dan waktu pengukuran.
- Draf memakai optimistic concurrency berbasis `version` untuk menolak penyimpanan versi basi. Kalibrasi menyimpan waktu absolut di server agar HP dan laptop menghitung kemajuan dari acuan yang sama. Satu kalibrasi hanya untuk satu sesi live: barisnya dihapus di transaksi yang membuat sesi. Sesi rentang waktu tidak memakainya.
- File foto disimpan pada filesystem; database menyimpan metadata dan relasinya.
- `/uploads/**` hanya untuk pengguna yang sudah masuk. `src/proxy.ts` berjalan sebelum penyaji statis (berkas yang sudah ada saat server start juga tertutup), route handler memeriksa ulang, dan cache-nya `private`.
- Tipe foto dibaca dari isi berkas (JPEG/PNG), bukan MIME atau nama. Satu permintaan memuat paling banyak 20 berkas; klien memecah antrean yang lebih panjang (`chunkPhotos`), total per kelompok tidak dibatasi. Foto ber-`sessionId` selalu memakai grup sesi itu. Unggahan yang gagal menghapus berkas yang sempat ditulis.
- Foto tahap 1–3 wizard ikut draf: berkasnya di `public/uploads/drafts/<draftId>/` (baris `BatchDraftPhoto`), hanya dibaca pemilik lewat `/api/v1/batch-drafts/[draftId]/photos` — route `/uploads` menolaknya. Id berkas tersimpan sejajar dengan caption di payload draf, jadi keduanya ditulis sekaligus. Berkas dibuang saat draf dihapus atau setelah terunggah ke kelompok; draf yang hanya kedaluwarsa masih menyimpan berkasnya.
- Kelompok menyimpan lokasi awal, pembeli, dan email pembeli (email hanya dikirim ke ADMIN). Kolom baru boleh kosong pada baris lama.
- Jendela keberangkatan, pembelian, dan kedatangan 05:00–12:00 WIB; durasi perjalanan dihitung dari jam berangkat.
- `PATCH` kelompok hanya menulis field yang berubah dan menolak `baseRevisionId` basi (409). Tidak ada fitur kunci kelompok: kolom `locked_at` dan status sesi `LOCKED` lama tetap tersimpan dan diekspor, tetapi tidak membatasi perubahan (`LOCKED` dibaca sebagai selesai). `correctionReason` opsional dan ikut dicatat bila dikirim. Koreksi sesi memakai pemeriksaan revisi yang sama, jumlah udang per sesi tidak boleh turun di bawah suhu yang tersimpan, dan mengganti ruang deteksi sebuah grup menghapus kalibrasinya.
- Menyelesaikan tahap: waktu selesai paling lambat mulai + durasi, kapan pun halamannya dibuka, dan tidak boleh di masa depan. Selesai otomatis (`auto: true`) hanya sesudah durasi habis dan mencatat `cleaningDone = false`; selesai manual wajib mengonfirmasi pembersihan. Status dibaca ulang di bawah kunci baris batch, jadi hanya satu perangkat yang berhasil.
- Waktu mulai/selesai tahap yang sudah selesai bisa diubah (`PATCH /sessions/{id}` dengan `startedAtUtc`/`endedAtUtc`). Dalam satu transaksi tautan data sensor tahap dilepas, waktu disimpan, lalu ditautkan ulang; baseline, durasi, dan status dihitung ulang dan `batch_revisions` mencatat waktu serta jumlah tautan sebelum/sesudah. Reading tidak pernah dihapus dan tautan tahap lain tidak diambil. Ditolak: tahap OPEN atau rentang menimpa tahap lain (409); durasi di luar 1–120 menit, selesai di masa depan, atau rentang baru tanpa data padahal sebelumnya ada (422).
- Menghapus tahap melepas data sensornya, mempertahankan fotonya (`sessionId` menjadi kosong), dan mencatat salinan tahap di `batch_revisions`. Menghapus paksa satu kelompok (`?force=true`) wajib menyertakan `confirm={batchId}`; karena revisinya ikut terhapus, jejaknya ditulis ke log (`batch_delete`). Hapus massal (`bulk-delete`) menolak `force` (422).
- Urutan waktu tahap diperiksa di form dan server (`stageStartProblem` di `src/shared/dataset/stage-order.ts`): tahap tidak boleh mulai sebelum udang dibeli dan harus berurutan menurut timepoint dalam satu grup (H0 sebelum H6). Mengubah jam pembelian ke sesudah tahap yang sudah ada juga ditolak. Durasi tahap harus menit bulat.
- Penanda baseline di grafik dan di CSV memakai satu aturan, `inBaseline` di `src/features/batches/server/session-readings.ts`.
- Aturan isian pencatatan berlaku di form (`model/batch-wizard.ts`) **dan** server (`server/dataset.ts`, `server/groups.ts`): pembelian minimal 2 ekor (tiap kelompok minimal 1); total udang kelompok suhu ruang dan dingin tidak melebihi jumlah yang dibeli; panjang udang lebih dari 0; maksimal 2 angka desimal; waktu berangkat, beli, dan tiba tidak di masa depan (longgar 5 menit). Pada koreksi, aturan baru hanya berlaku untuk nilai yang diubah agar data lama tetap bisa disunting.

**Kualitas data per tahap dan per kelompok** (`src/shared/telemetry/delivery-quality.ts`, `GET /api/v1/groups/{groupId}/quality`). Himpunannya hanya reading yang tertaut ke tahap selesai, dari ruang dan alat tahap, berwaktu `SYNCED`/`RECONSTRUCTED`, di rentang [mulai, selesai), tanpa duplikat `(deviceId, bootId, sequence)`. Angka kelompok menjumlahkan pembilang dan penyebut, bukan merata-ratakan persentase. Nilai yang tidak bisa dihitung = `null`.

| Metrik | Rumus |
| --- | --- |
| Kelengkapan | tersimpan / (durasi nyata / 500 ms), maksimal 100% |
| Keberhasilan pengiriman | tersimpan / jumlah rentang `sequence` (maks − min + 1) per alat dan boot di dalam tahap |
| Median latency | median `receivedAt − measuredAt`, hanya `SYNCED`; median negatif = `null` |
| Konsistensi interval | jeda terpanjang antar pembacaan (uptime alat bila satu boot) |

Batasan: firmware tidak menyimpan data saat terputus dan tidak menaikkan `sequence`, sehingga kehilangan selama terputus, di awal/akhir tahap, atau di antara dua boot tidak terlihat pada keberhasilan pengiriman. Pembacaan berwaktu `UNKNOWN` tidak ikut himpunan sehingga terhitung hilang. Reading yang tiba sesudah tahap diselesaikan tidak tertaut dan tidak dihitung.

### 6.1. Mengapa ERD dipisah menjadi entitas-entitas tersebut?

**Tujuan desain data adalah menjaga konteks pengamatan.** Satu baris sensor harus dapat dijelaskan asal alatnya, lokasinya pada waktu ukur, serta kaitannya dengan sampel. Data pengadaan, kondisi penyimpanan, login, dan telemetri berubah dengan frekuensi berbeda; memisahkannya menghindari penyalinan seluruh informasi itu pada setiap pembacaan.

| Keputusan relasi                                       | Alasan                                                                                                                                         | Konsekuensi / batas                                                                                                                                                                                                |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `CollectionBatch → SampleGroup → MeasurementSession`   | Pengadaan, pembagian kondisi penyimpanan, dan tahapan waktu merupakan konsep berbeda. Satu batch dapat diamati pada beberapa kondisi dan waktu | Membaca dataset lengkap memerlukan join. Schema saat ini hanya mengizinkan satu grup per kombinasi batch dan `storageCondition`; menambah beberapa replika pada kondisi sama memerlukan perubahan model/constraint |
| `Device` terpisah dari `Chamber`                       | Identitas alat harus tetap sama meskipun dipindahkan                                                                                           | Lokasi reading harus ditentukan dari assignment historis, bukan nama atau lokasi alat saat ini                                                                                                                     |
| `DeviceAssignment` sebagai penghubung berbatas waktu   | Hubungan alat–chamber berubah sepanjang waktu                                                                                                  | Rentang menggunakan batas awal inklusif dan akhir eksklusif `[mulai, selesai)`, sehingga perpindahan tepat pada waktu batas tidak menghasilkan dua assignment yang berlaku bersamaan                               |
| Reading menyimpan `assignmentId` dan `chamberId`       | Snapshot mempertahankan konteks pembacaan tanpa menghitung ulang dari status terbaru                                                           | Ada pengulangan FK yang disengaja; trigger database memeriksa kesesuaian device/chamber dengan assignment                                                                                                          |
| `SensorReading` dapat belum mempunyai sesi pengamatan  | Ingestion tetap berjalan walaupun operator belum menyelesaikan pencatatan sesi                                                                 | `src/features/batches/server/backfill.ts` mengaitkan reading berdasarkan alat, chamber, dan rentang waktu sesi. Worker tidak langsung memberi label sesi pada setiap insert                                        |
| `GroupCalibration` dan `BatchDraft` disimpan di server | Kalibrasi dan isian harus dapat dilanjutkan dari perangkat lain                                                                                | Perubahan perlu validasi serta pengendalian versi; localStorage tidak menjadi sumber utama untuk state bersama tersebut                                                                                            |
| `User` terpisah dari `AuthSession`                     | Satu akun dapat dipakai di beberapa browser dan satu sesi dapat dicabut tanpa mencabut semuanya                                                | Nama operator merupakan label atribusi yang dilaporkan klien pada akun bersama, bukan identitas personal yang diverifikasi secara terpisah                                                                         |
| `BatchPhoto` terpisah dari file foto                   | Metadata harus dapat diberi caption, urutan, dan konteks batch/grup/sesi tanpa memuat isi biner dalam row sensor                               | Backup harus mencakup database dan volume foto; keberadaan metadata saja belum memastikan file masih tersedia                                                                                                      |

### 6.2. Kunci, kardinalitas, dan aturan yang harus dipahami

**Primary key (PK)** mengidentifikasi satu row; **foreign key (FK)** menghubungkan row ke entitas lain. Pada Mermaid, `||` berarti tepat satu, `o{` berarti nol atau banyak, dan `o|` berarti nol atau satu. Setiap reading wajib mempunyai satu device, tetapi hubungan ke chamber atau sesi bisa belum ada. Jadi garis opsional pada ERD mencerminkan keadaan data yang memang diizinkan, bukan relasi yang terlupakan.

Mayoritas model memakai UUID sebagai PK `id`, sementara batch, grup, dan sesi juga mempunyai kode bisnis unik `batchId`, `groupId`, dan `sessionId`. Kode bisnis membantu penelusuran oleh operator; UUID memberi identitas internal. **Nama field saja tidak cukup untuk menebak target join:** `SensorReading.sessionId` merujuk `MeasurementSession.id` yang bertipe UUID, sedangkan `BatchPhoto.sessionId` merujuk kode bisnis `MeasurementSession.sessionId`. Demikian pula `AuthSession.deviceId` merupakan identitas perangkat login/browser, bukan FK ke alat ESP32 pada tabel `Device`.

Constraint penting dan alasan keberadaannya:

| Aturan                                            | Masalah yang dicegah                                                                      |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Unik `Device.mqttDeviceId`                        | Dua identitas alat internal memakai identitas topik yang sama                             |
| Unik `SensorReading(deviceId, messageId)`         | Retry MQTT menjadi pembacaan tambahan yang keliru                                         |
| Unik `MeasurementSession(groupId, timepointCode)` | Satu kelompok mempunyai dua tahap dengan kode waktu yang sama                             |
| Unik `SampleGroup(batchId, storageCondition)`     | Duplikasi kelompok kondisi yang sama menurut model eksperimen saat ini                    |
| Unik `GroupCalibration.groupId`                   | Lebih dari satu state kalibrasi aktif tersimpan sebagai row terpisah untuk grup yang sama |
| Unik `Notification(sessionId, kind)`              | Sweep berulang menghasilkan notifikasi jenis sama untuk sesi yang sama                    |
| CHECK nilai/kualitas dan waktu                    | Data tampak sah padahal nilainya hilang atau konteks waktunya tidak konsisten             |
| Exclusion constraint assignment                   | Satu alat dianggap berada pada dua chamber pada rentang yang bertumpang tindih            |

Aturan penghapusan juga berbeda menurut makna data. Relasi inti alat/reading dan banyak relasi dataset menggunakan `Restrict` untuk menahan penghapusan induk yang masih dirujuk. Metadata foto memakai `Cascade` terhadap batch serta `SetNull` terhadap grup/sesi. Perilaku endpoint penghapusan tetap harus dibaca bersama urutan operasi transaksinya; ERD saja tidak menjelaskan seluruh proses penghapusan.

### 6.3. Mengapa waktu, kualitas data, dan nilai mentah disimpan eksplisit?

- **Waktu ukur dipisah dari waktu terima:** paket terlambat tidak boleh dianggap diukur saat jaringan pulih. `DeviceTimeReference` membantu merekonstruksi waktu dari acuan boot/uptime bila tersedia; kualitas UNKNOWN menyatakan bahwa instant pengukuran belum dapat dipercaya.
- **UTC disimpan, WIB ditampilkan:** instant yang sama tetap dapat dibandingkan antara alat dan server. PostgreSQL `timestamptz` menyimpan instant dan menampilkannya menurut zona sesi, bukan menyimpan nama zona asli input; zona WIB diterapkan pada input/tampilan aplikasi. [Semantik waktu PostgreSQL](https://www.postgresql.org/docs/15/datatype-datetime.html).
- **Nilai gagal dipisah dari angka nol:** `null` dengan kualitas SENSOR_ERROR tidak mempunyai arti yang sama dengan pembacaan valid bernilai 0. Memakai nol sebagai pengganti error akan mencemari grafik, rerata, baseline, dan dataset.
- **Raw ADC dipertahankan:** jejak masukan sensor tetap tersedia untuk analisis atau perhitungan ulang. Nilai ini belum merupakan konsentrasi ppm terkalibrasi; perhitungan lokal Nextion tidak membuat kolom raw di web berubah makna. Menyimpan hanya hasil transformasi akan menyulitkan evaluasi ulang jika rumus/kalibrasi berubah.
- **Payload logis dan hash disimpan:** kolom terstruktur melayani query rutin, sedangkan payload membantu penelusuran isi pesan. JSONB bukan arsip byte asli; bila reproduksi persis byte diperlukan, dibutuhkan mekanisme penyimpanan tambahan.

### 6.4. Mengapa riwayat memakai urutan dan snapshot?

Urutan waktu saja dapat mempunyai nilai yang sama pada beberapa reading, dan pesan lama bisa masuk setelah halaman pertama riwayat diambil. `historySequence` memberi identitas urutan masuk yang dipakai bersama snapshot untuk membatasi himpunan data yang terlihat oleh pagination/ekspor. Row watermark diperbarui dalam transaksi insert yang sama supaya pembaca tidak melihat nomor yang kemudian diisi oleh transaksi yang belum commit.

Ini berbeda dari menganggap `max(sequence)` atau timestamp saat ini otomatis menjadi batas snapshot yang aman. Konsekuensinya, writer berbagi lock watermark. Mekanisme ini perlu dipertahankan semantiknya ketika dioptimalkan; mengganti menjadi counter dengan urutan alokasi yang berbeda dari urutan commit dapat membuka kembali celah pagination. Snapshot ini berlaku untuk visibilitas riwayat telemetri, bukan jaminan bahwa seluruh metadata batch/sesi menjadi immutable atau terversi historis.

## 7. Infrastruktur deployment

Topologi dasar dalam `deploy/compose.production.yml` menempatkan layanan pada satu Docker host. Penyedia VPS, jumlah CPU/RAM, kapasitas disk, dan konfigurasi server yang sedang aktif tidak ditetapkan oleh file ini.

```mermaid
flowchart TB
    B[Browser] -->|HTTPS 443| P
    E[ESP32] -->|MQTTS 8883| M
    subgraph Host[Docker host / VPS sesuai template produksi]
        subgraph FN[Network frontend]
            P[proxy - Nginx]
            W[web - Next.js :3000]
            P --> W
        end
        subgraph BN[Network backend - internal]
            D[(postgres :5432)]
            I[worker - Node.js\nHealth :8081]
        end
        subgraph MN[Network mqtt]
            M[mosquitto :8883\nAdmin internal :1883]
        end
        W --> D
        I --> D
        I <--> M
        W -. Administrasi broker opsional .-> M
        G[migrate - one-shot] --> D
        V[(Named volumes dan file secrets)]
        D --- V
        M --- V
        W --- V
    end
```

Setiap service hanya digambar sekali untuk keterbacaan. Keanggotaan network sebenarnya: web = frontend/backend/mqtt; worker = backend/mqtt; postgres dan migrate = backend; proxy = frontend; mosquitto = mqtt.

| Service     | Peran deployment                            | Eksposur pada template dasar                                |
| ----------- | ------------------------------------------- | ----------------------------------------------------------- |
| `proxy`     | Nginx, HTTPS, redirect HTTP, rate limiting  | Host port 80 dan 443                                        |
| `web`       | Next.js frontend dan API                    | Port 3000 di network Docker; tidak dipublish ke host        |
| `worker`    | Ingestion MQTT dan evaluasi kestabilan sesi | Health port 8081 di network Docker                          |
| `postgres`  | PostgreSQL 15                               | Port 5432 internal; tidak dipublish ke host                 |
| `mosquitto` | Broker MQTT dengan persistence              | Host port 8883; listener admin 1883 hanya di network Docker |
| `migrate`   | Menjalankan Prisma Migrate                  | Job sekali jalan melalui profile `tools`                    |

Persistence menggunakan empat named volume: `postgres-data`, `mqtt-data`, `uploads-data`, dan `next-cache`. Sertifikat serta credential sensitif utama dipasang sebagai file melalui Compose secrets. Credential MQTT admin opsional pada template saat ini menggunakan environment variable tersendiri.

Dockerfile menyediakan target runtime bersama untuk web/worker dan target migration tersendiri. Runtime aplikasi memakai user non-root. Compose menetapkan filesystem aplikasi read-only, direktori sementara melalui tmpfs, restart policy, healthcheck, serta rotasi log.

### Alternatif reverse proxy pada host

Workflow CD mengenali keberadaan `deploy/compose.vps.override.yml`. Jalur ini ditujukan untuk Nginx/CloudPanel pada host, dengan origin web di `127.0.0.1:8095`, sehingga container proxy dasar tidak dijalankan. File override tersebut tidak tersedia pada workspace yang dianalisis. Karena itu, CloudPanel dicatat sebagai jalur deployment yang didukung workflow, bukan layanan aktif yang sudah diverifikasi.

### 7.1. Mengapa Docker Compose dan satu host pada template awal?

**Pilihan dan manfaat.** Web, worker, broker, database, serta proxy mempunyai konfigurasi dan lifecycle berbeda. Compose mendefinisikan service, network, volume, dan hubungan startup dalam satu konfigurasi yang dapat direview. Dockerfile multi-stage memisahkan build dari runtime; web dan worker memakai hasil build yang sama sehingga kontrak kode konsisten. Konsep service dan resource Compose dijelaskan pada [model aplikasi Docker Compose](https://docs.docker.com/compose/intro/compose-application-model/).

**Alternatif dan konsekuensi.** Menjalankan semuanya langsung sebagai proses host mengurangi lapisan container, tetapi dependency, startup, dan konfigurasi perlu dikelola lewat tooling host. Kubernetes atau platform terkelola dapat relevan untuk multi-host, failover, dan kebutuhan operasi yang lebih besar, dengan tambahan konfigurasi dan keahlian. Untuk template sekarang, Compose membatasi jumlah komponen operasional; satu host tetap menjadi titik kegagalan bersama dan restart policy bukan pengganti high availability.

**Mengapa worker tidak ditempatkan hanya di fungsi HTTP/serverless.** Kode sekarang memerlukan subscription MQTT berumur panjang dan foto pada volume persisten. Deployment berbasis request saja perlu memindahkan tugas tersebut ke src/worker/storage eksternal. Ini bukan pernyataan bahwa Next.js tidak dapat di-host pada platform tersebut; yang harus dibawa adalah seluruh kebutuhan runtime sistem, bukan UI saja.

### 7.2. Mengapa Nginx, network internal, dan secret file?

Nginx menjadi pintu masuk HTTP/HTTPS agar terminasi sertifikat, pembatasan request/body, dan forwarding stream ditangani pada satu batas jaringan. Ini sejalan dengan [panduan self-hosting Next.js](https://nextjs.org/docs/app/guides/self-hosting). Keuntungannya adalah kebijakan transport tidak perlu diulang di setiap route; konsekuensinya, timeout, buffering SSE, serta batas upload proxy dan aplikasi harus selaras. Caddy, Traefik, atau proxy host yang dikelola panel merupakan alternatif, bukan kebutuhan untuk mengubah logika dataset.

Database berada pada network internal dan tidak dipublish ke host agar akses data melewati service yang mempunyai izin. Role runtime dipisahkan dari role migrasi untuk membatasi kewenangan operasi sehari-hari. Secret file memisahkan credential dari image dan file kode; konfigurasi Compose berbasis file ini tetap memerlukan pengamanan host dan distribusi secret, serta tidak boleh dianggap otomatis menyediakan secret manager atau enkripsi saat disimpan.

### 7.3. Mengapa foto pada volume lokal?

Penyimpanan filesystem sesuai dengan template satu host dan endpoint upload yang sudah ada. Database cukup menyimpan path, caption, dan relasi, sehingga query dataset tidak membawa berkas foto. Named volume mempertahankan file melintasi penggantian container.

Konsekuensinya, volume bukan backup dan host tetap memegang data utama. Operasi filesystem dan transaksi PostgreSQL juga bukan satu transaksi atomik; penanganan error aplikasi tidak menjamin semua skenario crash bebas file yatim atau metadata tanpa file. Backup/restore perlu mencocokkan DB dengan berkas. Object storage, misalnya layanan yang kompatibel dengan S3, menjadi alternatif ketika dibutuhkan web multi-host atau pengelolaan file terpisah; belum digunakan pada implementasi ini.

## 8. Keamanan dan operasional

| Area                | Implementasi yang ditemukan                                                                    |
| ------------------- | ---------------------------------------------------------------------------------------------- |
| Password            | scrypt dengan salt acak melalui `node:crypto`                                                  |
| Sesi web            | Token opaque acak; database menyimpan hash SHA-256, expiry, dan revocation                     |
| Cookie              | HttpOnly, SameSite=Lax, dan Secure di production                                               |
| Otorisasi           | Role ADMIN dan VIEWER, diperiksa pada route API; nama operator dicatat terpisah dari akun      |
| Mutasi HTTP         | Pemeriksaan Origin/Referer dan validasi token CSRF bila dikirim                                |
| Transport web       | HTTPS pada proxy, TLS 1.2/1.3, dan header keamanan                                             |
| Transport MQTT      | Listener produksi MQTTS, verifikasi sertifikat/CA, password, dan ACL topik                     |
| Database            | Network backend internal, role runtime terpisah dari role migrasi, connection pool             |
| Pembatasan trafik   | Rate limiting Nginx, antrean worker terbatas, batas payload broker, dan batas ekspor           |
| Log                 | Structured JSON, correlation/request context, redaksi field sensitif, dan rotasi log container |
| Health web          | `/api/health/live` dan `/api/health/ready`                                                     |
| Health worker       | `/health/live` dan `/health/ready`; readiness memeriksa MQTT, subscription, dan DB             |
| Pelacakan ingestion | `IngestOutcome` dan API `/api/v1/ingest/health`                                                |

Default Compose membatasi worker menjadi 5 pekerjaan paralel dengan antrean 500 pesan. Pool PostgreSQL default adalah 5 koneksi **per proses**. Worker menggunakan reconnect dengan exponential backoff dan jitter, serta menutup pekerjaan/koneksi saat shutdown. Antrean penuh menyebabkan pesan masuk dibuang dan hasilnya dicatat secara best-effort.

Mosquitto menyediakan dua mekanisme administratif pada konfigurasi saat ini: password file + ACL pada listener TLS, serta Dynamic Security pada listener internal. Kode provisioning perangkat tersedia di `src/server/mqtt/mosquitto-admin.ts`; akun yang dibuat lewat Dynamic Security tidak boleh diasumsikan otomatis tersedia pada password file listener TLS. Keselarasan provisioning dengan listener yang dipakai alat perlu diperiksa pada konfigurasi server.

### 8.1. Mengapa sesi lokal, role, dan atribusi operator dipisah?

Rancangan awal mencatat akun lokal sebagai baseline karena belum ada identity provider yang diberikan. Implementasi sekarang menggunakan sesi opaque yang diverifikasi ke database. Manfaatnya, sesi browser tertentu dapat dicabut dari server, dan status akun/role dapat diperiksa pada akses API. Biayanya adalah ketergantungan query sesi dan kewajiban mengelola login serta credential aplikasi.

JWT atau OIDC merupakan alternatif dengan kebutuhan berbeda. JWT tidak wajib dipakai hanya karena API mengirim JSON; kebutuhan pencabutan segera tetap memerlukan rancangan tersendiri. OIDC layak dievaluasi bila tersedia akun institusi/SSO dan pemetaan role yang disepakati. Nama operator pada akun bersama membantu atribusi operasional, tetapi tidak memberi pembuktian identitas individu setara akun personal.

Hash password scrypt dan hash token sesi melayani kebutuhan berbeda: password berasal dari masukan manusia, sedangkan token sesi dibuat acak oleh server. Cookie HttpOnly mengurangi keterbacaan token oleh JavaScript; pemeriksaan origin/CSRF dan otorisasi tetap dibutuhkan pada operasi mutasi.

### 8.2. Mengapa status koneksi, freshness, liveness, dan readiness berbeda?

Alat yang tersambung belum tentu menghasilkan pengukuran baru; nilai terakhir yang masih tampil belum tentu fresh. Karena itu koneksi perangkat dan umur data dinilai terpisah. Di dashboard v2, data lebih tua dari 15 detik menghentikan jendela live di data terakhir dan memunculkan banner offline; perangkat yang masih ONLINE menurut server ditulis netral "Online · tanpa data baru", bukan hijau. Demikian pula liveness menilai proses masih hidup, sedangkan readiness menilai dependency yang diperlukan siap. Container worker memakai liveness agar gangguan DB/broker tidak otomatis diperlakukan sebagai proses mati; Docker healthcheck sendiri juga tidak otomatis merestart container yang hanya berstatus unhealthy.

**Status kesegaran udang adalah indikasi berbasis ambang, bukan model ML.** Tabel ambang tetap (`src/shared/dataset/freshness-reference.ts`) disusun dari dua batch uji dan dipakai penilaian sesi pengujian dan ekspor, bukan kartu dashboard: kartu sensor hanya menampilkan pengukuran (nilai, perubahan, keadaan data) tanpa badge Segar/Dapat dikonsumsi/Busuk dan tanpa bar zona. Ringkasan server tetap memuat `mq137Median30s` (30 detik terakhir) sebagai data. Tidak ada model yang dilatih atau dijalankan, dan hasilnya bukan uji laboratorium. Lihat [design-system.md §13.4](design-system.md#134-status-kesegaran-aturan-p1p5).

| Skenario                               | Perilaku yang didukung desain sekarang                                      | Batas / alasan                                                                                                                           |
| -------------------------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Pesan dikirim ulang setelah ACK hilang | Identitas dan hash sama dikenali sebagai duplicate                          | Menjaga retry tidak menambah sampel palsu; tidak membuat seluruh pengiriman menjadi exactly-once end-to-end                              |
| DB tidak dapat diakses                 | Commit/ACK accepted tidak berhasil; error tercatat                          | Broker menerima pesan bukan bukti DB menyimpan. Pemulihan bergantung retry dan state yang masih tersedia, bukan janji replay tanpa batas |
| Broker terputus                        | Worker menjadwalkan reconnect dengan backoff/jitter                         | Menghindari percobaan koneksi rapat terus-menerus; kesalahan credential/sertifikat permanen tetap memerlukan koreksi                     |
| Antrean worker penuh                   | Pesan masuk dibuang; outcome dicatat best-effort                            | Menjaga batas memori, dengan konsekuensi potensi kehilangan. Outage DB juga dapat menggagalkan pencatatan outcome                        |
| SSE terputus                           | Browser menyambung ulang dan tetap memakai polling REST                     | Dashboard mempunyai jalur pemulihan; latensi tidak dijamin selalu 500 ms                                                                 |
| Web direstart                          | Koneksi browser terputus lalu dapat dibuka ulang; worker adalah proses lain | Pemisahan proses mengurangi ketergantungan pada request web, tetapi deploy yang mengganti keduanya tetap menghentikan keduanya sementara |
| Server kehilangan disk/host            | Named volume di host saja tidak cukup untuk memulihkan                      | Memerlukan backup di luar host dan latihan restore; belum dibuktikan oleh pemeriksaan kode ini                                           |

Angka 5 untuk concurrency/pool dan 500 untuk antrean adalah default konfigurasi, bukan hasil sizing beban. Antrean lebih besar menyerap lonjakan lebih lama, tetapi menaikkan penggunaan memori serta waktu tunggu dan tidak memperbaiki throughput DB yang sudah jenuh.

## 9. Build, pengujian, dan pengiriman aplikasi

Alur CI yang didefinisikan:

`Push / Pull Request ke main → npm ci → generate Prisma → migrasi + seed DB tes → lint → typecheck → unit/DB/API tests → build Next.js → HTTP smoke test`

Job terpisah memvalidasi Compose dan membangun target image runtime serta migration. Suite tambahan untuk MQTT, browser, dan integrasi tersedia pada direktori `test/`; keberadaan suite tidak berarti seluruhnya dijalankan oleh setiap job CI.

Alur CD yang didefinisikan:

`Push main / release / dispatch → build image → push GHCR → SSH ke VPS → pull image → migrasi → up layanan → tunggu healthcheck`

Deploy SSH bergantung pada repository secrets `SSH_HOST`, `SSH_USER`, dan `SSH_KEY`. Workflow melewati deploy server jika secrets itu tidak tersedia. CI dan CD dipicu sebagai workflow terpisah; CD tidak mendeklarasikan ketergantungan pada hasil workflow CI.

Penyusunan dokumen ini tidak menjalankan pipeline, test runtime, build, atau deployment. Keterangan di atas menjelaskan konfigurasi yang tersedia.

### 9.1. Mengapa pipeline dan migrasi dipisahkan demikian?

Lint/typecheck memeriksa kode, tes DB memeriksa constraint/transaksi, tes API memeriksa kontrak akses, dan HTTP smoke test memeriksa server Next.js yang benar-benar berjalan. Pemeriksaan ini saling melengkapi: build berhasil belum membuktikan assignment atau ekspor benar. Tag image berbasis commit membantu mengidentifikasi artefak yang dirilis; tag `latest` saja tidak cukup untuk mengetahui kode yang pernah berjalan.

Migrasi dijalankan sebagai job terpisah karena perubahan schema tidak boleh berlomba saat beberapa instance aplikasi start. Target migration membawa CLI/tooling yang tidak diperlukan proses runtime. Konsekuensinya, rilis perlu mempertimbangkan kesesuaian schema dengan aplikasi lama selama transisi; rollback image tidak otomatis membatalkan migrasi database.

GitHub Actions dan GHCR sesuai dengan kode serta workflow yang sudah berada di GitHub. Platform CI atau registry lain dapat menjalankan langkah setara, tetapi perpindahan menambah pengelolaan credential dan konfigurasi. Integrasi yang ada bukan bukti semua gate sudah menjadi syarat deploy: workflow CD masih terpisah dari CI. Jika kebijakan rilis mewajibkan seluruh tes lolos sebelum deploy, dependency/gate itu perlu ditegakkan secara eksplisit.

## 10. Batas implementasi dan kapasitas

- **Prometheus:** masih disebut pada dokumen historis dan enum provenance `PROMETHEUS_IMPORT`, tetapi jalur runtime yang ditemukan memakai MQTT → worker → PostgreSQL. Tidak ditemukan layanan Prometheus/Grafana dalam Compose produksi yang dianalisis.
- **Analisis kesegaran:** kode menyediakan monitoring, evaluasi kestabilan sensor, kualitas dataset, dan pencatatan hasil. Tidak ditemukan layanan inferensi machine learning untuk klasifikasi otomatis kesegaran udang pada jalur runtime yang ditelusuri.
- **Ketersediaan:** template mempunyai satu instance tiap service utama. Replica database, failover, dan load balancer lintas host tidak didefinisikan.
- **Ketahanan di alat:** firmware acuan mempertahankan pesan yang menunggu ACK dalam RAM. Penyimpanan antrean offline ke flash/SD tidak terlihat pada sketch tersebut; restart alat tidak mempunyai jaminan mempertahankan pending payload.
- **Skala browser:** SSE masih melakukan query database per koneksi. Kenaikan jumlah browser menambah beban query, walaupun pengiriman ke browser berbentuk stream.
- **Skala worker:** worker menggunakan client ID dan subscription biasa. Menambah replica membutuhkan desain pembagian pesan/client ID; parameter concurrency saat ini mengatur pekerjaan di satu proses.
- **Berkas foto:** storage terikat volume lokal. Menambah web replica pada host berbeda membutuhkan akses penyimpanan berkas bersama agar foto konsisten.
- **Backup dan kapasitas:** panduan backup/restore ada pada runbook, tetapi job backup terjadwal tidak ditemukan di Compose/workflow yang dianalisis. RPO, RTO, CPU/RAM, batas disk, dan retensi data aktual belum dapat disimpulkan dari repository.

### 10.1. Bagaimana memperkirakan pertumbuhan dan kapan desain ditinjau?

Gunakan jumlah reading, koneksi browser, dan pola query sebagai dasar sizing. Satu payload berisi beberapa sensor dan disimpan sebagai **satu row SensorReading**, bukan lima row terpisah. Dengan asumsi alat benar-benar mengirim terus pada target 2 pesan/detik:

`reading per hari = jumlah alat × pesan per detik × 86.400`

| Skenario asumsi                | Reading/hari | Reading/30 hari |
| ------------------------------ | -----------: | --------------: |
| 1 alat, 2 pesan/detik, 24 jam  |      172.800 |       5.184.000 |
| 10 alat, 2 pesan/detik, 24 jam |    1.728.000 |      51.840.000 |

Ini perhitungan pertumbuhan, bukan bukti kapasitas server atau laju aktual firmware. Ukuran disk harus diukur dari row, JSONB, index, WAL, foto, serta kebutuhan backup; angka byte per row tidak tersedia. Operasi laboratorium yang hanya berlangsung beberapa jam harus menggunakan durasi aktif sebenarnya.

Untuk SSE chamber, 100 koneksi dengan jeda cek 500 ms dapat mendekati 200 query polling/detik jika setiap iterasi singkat, sebelum query latest, grafik, kalibrasi, atau ekspor. Latensi query dan penjadwalan akan mengubah angka aktual. Artinya, jumlah browser juga merupakan faktor beban walaupun jumlah alat tetap.

| Gejala terukur                        | Data yang perlu diperiksa                                   | Arah evaluasi, belum diimplementasikan                                                                |
| ------------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Query riwayat/ekspor melambat         | Query plan, jumlah row yang dibaca, index, durasi p95/p99   | Perbaiki query/index dan rentang ekspor sebelum memisahkan database                                   |
| Ingestion tertinggal / queue penuh    | Laju masuk/commit, waktu transaksi, lock watermark, CPU/I/O | Profil transaksi dan aturan urutan; baru tentukan batching, antrean durable, atau pembagian ingestion |
| Banyak browser menghabiskan pool      | Jumlah stream, query per detik, pool wait, koneksi aktif    | Pertimbangkan pembacaan bersama/fan-out event, bukan sekadar menaikkan pool                           |
| Retensi atau restore terlalu berat    | Pertumbuhan tabel/index, durasi backup dan restore          | Tentukan arsip/retensi, partisi atau kemampuan time-series sesuai hasil ukur                          |
| Dibutuhkan akses saat satu host gagal | Target downtime dan prosedur pemulihan                      | Evaluasi database terkelola/replica dan deployment multi-host dengan storage yang sesuai              |
| Foto harus dibaca beberapa web host   | Lokasi volume, volume upload/download, proses backup        | Evaluasi object storage/shared storage                                                                |
| Akses harus mengikuti akun institusi  | Identity provider, role, pencabutan, audit pengguna         | Evaluasi OIDC dan akun personal                                                                       |

Sasaran p95/p99, retensi, **RPO** (batas kehilangan data yang dapat diterima), dan **RTO** (target waktu pemulihan) perlu ditentukan bersama pemilik sistem. Tidak ada angka SLA baru yang ditetapkan oleh dokumen ini. Pengukuran yang dibutuhkan dapat dilakukan melalui log, probe, analisis PostgreSQL, dan pengujian beban terkontrol; tabel ini tidak menyatakan dashboard metrik tersebut sudah tersedia.

## 11. Panduan pengembangan dan pemeliharaan

Fitur UI ditempatkan pada `app/` dan `components/`, dengan pengambilan data berulang pada `hooks/`. Aturan dataset yang dipakai beberapa endpoint ditempatkan pada `src/features/batches/server/`. Kontrak yang dipakai web dan worker ditempatkan pada `src/shared/`. Perubahan struktur data dibuat melalui schema Prisma dan migrasi, kemudian diuji pada batas DB/API yang relevan. Perubahan format pesan sensor perlu diselaraskan antara firmware, schema bersama, worker, dan fixtures pengujian.

Dokumen ini perlu diperbarui ketika terjadi perubahan dependency utama, protokol telemetri, schema database, mekanisme pembaruan browser, storage, atau topologi deployment. Alasan yang tercatat pada rancangan lama dirujuk sebagai konteks, sedangkan perbandingan baru diberi status analisis. Jangan menyebut alternatif sudah ditolak tim tanpa bukti keputusan. Catatan keputusan berikutnya perlu memuat masalah, pilihan, alternatif, konsekuensi, sumber bukti, status, dan pemicu evaluasi ulang.

### 11.1. Bagaimana memverifikasi perubahan arsitektur berikutnya?

Untuk perubahan kontrak sensor, verifikasi payload valid, duplikat identik, ID sama dengan isi berbeda, waktu UNKNOWN/RECONSTRUCTED, dan retry setelah commit/ACK terputus. Untuk perubahan data eksperimen, verifikasi relasi batch–grup–sesi, interval assignment, pembacaan batas waktu sesi, serta kesesuaian riwayat dan CSV. Untuk perubahan deployment, verifikasi stream melalui proxy, persistence DB/foto setelah container diganti, readiness saat dependency gagal/pulih, serta restore pada lingkungan terpisah.

Pilih pemeriksaan sesuai perubahan, dan bandingkan hasil dengan kebutuhan penelitian/operasi yang dinyatakan. Kenaikan throughput tidak cukup bila perubahan menghilangkan jejak alat, waktu, kualitas, atau konsistensi ekspor. Skenario tersebut adalah panduan validasi perubahan ke depan; penambahan dokumentasi ini tidak menyatakan semua skenario sudah dijalankan.

## 12. Peta sumber verifikasi

| Materi                                          | Sumber repository                                                                                                                                                                                              |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dependency dan perintah aplikasi                | `package.json`, `package-lock.json`                                                                                                                                                                            |
| Domain dan cara menjalankan aplikasi            | `README.md`, `.env.example`                                                                                                                                                                                    |
| Build runtime                                   | `Dockerfile`                                                                                                                                                                                                   |
| Layanan, network, volume, secret                | `deploy/compose.production.yml`, `deploy/.env.production.example`                                                                                                                                              |
| Reverse proxy dan HTTPS                         | `deploy/nginx/default.conf.template`                                                                                                                                                                           |
| Broker dan ACL                                  | `docker/mosquitto/config/mosquitto-tls.conf`, `docker/mosquitto/config/acl.txt`                                                                                                                                |
| Worker, antrean, dan koneksi MQTT               | `src/worker/index.ts`, `src/worker/config.ts`                                                                                                                                                                  |
| Validasi dan transaksi ingestion                | `src/worker/pipeline.ts`, `src/worker/storage.ts`, `src/shared/telemetry/schema.ts`, `src/server/ingest/canonical.ts`, `src/shared/time/time.ts`                                                                 |
| Schema dan database pool                        | `prisma/schema.prisma`, `prisma/migrations/`, `src/server/db/client.ts`                                                                                                                                        |
| SSE dan fallback dashboard                      | `src/app/api/v1/chambers/[chamberId]/stream/route.ts`, `src/features/chambers/hooks/useChamberStream.ts`, `src/features/chambers/hooks/useChamberLatest.ts`, `src/features/chambers/hooks/useChartSeries.ts`, `src/features/chambers/pages/ChamberPage.tsx` |
| Kalibrasi dan draf lintas perangkat             | `src/features/batches/server/calibration.ts`, `src/features/batches/server/batch-drafts.ts`, `src/app/api/v1/batch-drafts/[draftId]/route.ts`                                                                  |
| Sesi, password, dan akses                       | `src/server/auth/session.ts`, `src/server/auth/password.ts`, `src/server/auth/guard.ts`                                                                                                                        |
| Foto                                            | `src/app/api/v1/batches/[batchId]/photos/route.ts`, `src/app/uploads/[...path]/route.ts`                                                                                                                       |
| Evaluasi kestabilan dan log                     | `src/worker/stability.ts`, `src/shared/calibration/stability.ts`, `src/server/logging/logger.ts`                                                                                                                           |
| Provisioning broker                             | `src/server/mqtt/mosquitto-admin.ts`, `deploy/scripts/setup-mosquitto-dynsec.sh`                                                                                                                               |
| Firmware perangkat acuan                        | `firmware/E_Sniffer_ESP32/E_Sniffer_ESP32.ino`, `src/shared/telemetry/units.ts`                                                                                                                                          |
| CI/CD                                           | `.github/workflows/ci.yml`, `.github/workflows/cd.yml`                                                                                                                                                         |
| Prosedur operasi yang sudah tersedia            | `handbook/architecture.md`                                                                                                                                                                                     |
| Alasan arsitektur awal, masih berstatus usulan  | `handbook/architecture.md`                                                                                                                                                                                     |
| Alasan state bersama dan perbaikan sinkronisasi | `handbook/architecture.md`, `handbook/architecture.md`                                                                                                                                                         |
| Constraint PostgreSQL yang melampaui schema ORM | `prisma/migrations/20260930_init/migration.sql`                                                                                                                                                                |
| Pengaitan reading ke sesi dan batas waktu       | `src/features/batches/server/backfill.ts`, `src/features/batches/server/session-window.ts`                                                                                                                     |
| Jam server pada browser dan cursor riwayat      | `src/client/client-clock.ts`, `src/server/http/pagination.ts`                                                                                                                                                   |

Referensi eksternal ditautkan di dekat penjelasan yang didukungnya dan diperiksa saat revisi. Dokumentasi vendor menjelaskan kemampuan teknologi; alasan kecocokan untuk eSniffer tetap diturunkan dari kebutuhan, kode, dan batas bukti proyek. Halaman vendor yang memakai versi berjalan tidak menjadi dasar mengubah versi dependency pada tabel stack.
