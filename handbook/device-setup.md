# Menghubungkan perangkat E-Sniffer

Panduan ini menjelaskan alur modem/router, hotspot HP, dan lingkungan lokal. Source perangkat yang dibagikan berada di [firmware](../firmware/README.md); konfigurasi nyata tetap lokal.

## Dua koneksi yang perlu disiapkan

| Tujuan | Konfigurasi | Penggunaan |
| --- | --- | --- |
| Dashboard web | `APP_BASE_URL` pada server web | Browser membuka dashboard melalui HTTP/HTTPS |
| Broker MQTT | Host/port pada `firmware/E_Sniffer_ESP32/config.h` | ESP32 mengirim telemetry/status; worker mengonsumsinya |

Firmware template memakai broker MQTTS port 8883 dan CA publik. Sesuaikan hostname dengan broker deployment serta sertifikatnya. Perangkat, broker dan worker harus memakai device ID, akun dan topic yang cocok. Domain dashboard yang dibuka browser dapat berbeda dari hostname broker.

## Persiapan satu kali

1. Pastikan perangkat ESP32-S3, sensor dan Nextion mendapat daya yang memadai.
2. Pasang board/library dan buka sketch sesuai [README firmware](../firmware/README.md).
3. Salin `firmware/E_Sniffer_ESP32/config.example.h` menjadi `firmware/E_Sniffer_ESP32/config.h`.
4. Isi `WIFI_SSID`, `WIFI_PASSWORD`, `MQTT_BROKER_HOST`, `MQTT_BROKER_PORT`, `DEVICE_ID`, `MQTT_PASSWORD`, dan CA yang diberikan pengelola broker.
5. Verifikasi/compile, upload, lalu buka serial monitor untuk memeriksa Wi-Fi, waktu/NTP dan koneksi MQTT.
6. Daftarkan device ID pada dashboard dan pasangkan perangkat dengan chamber. Assignment menentukan chamber tempat telemetry dicatat.

`config.h` diabaikan Git. Hindari menaruh password pada template, tangkapan layar, logbook bersama atau commit. Rantai sertifikat broker harus cocok dengan hostname dan trust anchor firmware. Sinkronisasi waktu diperlukan untuk validasi TLS dan timestamp.

## Menggunakan modem atau router

Gunakan jaringan Wi-Fi 2,4 GHz yang tersedia dari modem/router. Atur SSID dan password pada config lokal firmware, lalu tempatkan alat dalam jangkauan sinyal. Pastikan router memiliki koneksi internet dan mengizinkan koneksi keluar ke broker port 8883. Halaman login jaringan/captive portal membutuhkan penanganan tersendiri dan tidak tersedia pada sketch ini.

Setelah upload, periksa urutan log: tersambung Wi-Fi, waktu berhasil disinkronkan, MQTT tersambung, status/telemetry terkirim, kemudian application ACK diterima. Worker mengirim ACK setelah transaksi database commit.

## Menggunakan hotspot HP

1. Aktifkan data seluler dan hotspot. Pilih pita 2,4 GHz; gunakan mode kompatibilitas pada HP yang menyediakannya.
2. Isi SSID/password hotspot pada config lokal, lalu upload firmware.
3. Pertahankan hotspot aktif selama pengujian; perhatikan penghematan baterai yang dapat memutusnya.
4. Buka dashboard hosted dari HP/laptop. Koneksi browser dan telemetry dapat memakai jaringan berbeda selama keduanya mencapai server/broker yang sesuai.

Perubahan SSID/password memerlukan pembaruan config firmware dan upload ulang. Sketch menggunakan Wi-Fi bawaan ESP32-S3 untuk tersambung ke access point yang disiapkan.

## Pengembangan lokal

Ikuti [setup development](development.md) untuk PostgreSQL, web dan worker. Pada mode lokal, alamat broker harus dapat dijangkau ESP32 dari jaringan perangkat. Alamat `127.0.0.1` pada ESP32 menunjuk perangkat itu sendiri; gunakan alamat LAN komputer atau broker yang tersedia di jaringan.

Script `npm run mosquitto:up` mengikat port host pada loopback untuk pengembangan komputer. Menghubungkan alat fisik ke broker LAN memerlukan konfigurasi listener/firewall jaringan yang sesuai, autentikasi/ACL dan akses dari perangkat. Pengelola jaringan perlu menyediakan konfigurasi tersebut; jangan membuka port database atau menyalin secret produksi ke lingkungan lokal.

Template broker berada di `docker/mosquitto/config/`. Konfigurasi development membaca password file yang telah dibuat dengan `mosquitto_passwd`; `passwords.txt.example` menjelaskan format/contohnya. Kredensial worker dan perangkat harus sesuai ACL. Untuk produksi gunakan template TLS dan [panduan operasi](operations.md).

## Memeriksa hasil

- Device terdaftar, aktif, dan memiliki assignment chamber yang benar.
- Worker tersambung ke broker serta sudah berlangganan telemetry/status.
- Waktu pengukuran dan kualitas sensor tersedia pada dashboard.
- Status koneksi, kesegaran data dan kesehatan request diperiksa sesuai [arsitektur](architecture.md); masing-masing memiliki arti tersendiri.
- Data tersimpan pada PostgreSQL dan terlihat pada riwayat/CSV sesuai rentang serta perangkat yang diterapkan.

Health web tersedia melalui `/api/health/live` dan `/api/health/ready`. Worker memiliki `/health/live` dan `/health/ready` pada port internal 8081. Liveness membuktikan proses hidup; readiness juga memeriksa dependency. Penampilan ONLINE saja belum membuktikan seluruh alur pencatatan/ekspor benar.

## Penanganan masalah

| Gejala | Pemeriksaan |
| --- | --- |
| SSID tidak ditemukan | Pita 2,4 GHz, nama SSID, jarak dan hotspot tetap aktif |
| Wi-Fi tersambung tetapi MQTT gagal | DNS/hostname broker, port, koneksi internet, NTP, CA dan credential broker |
| TLS ditolak | Kesesuaian hostname/SAN, trust anchor, fullchain broker dan waktu perangkat |
| Pesan ditolak/no assignment | Device ID terdaftar, device aktif dan assignment sesuai chamber/rentang waktu |
| Worker belum ready | Koneksi PostgreSQL, MQTT, subscription dan lokasi file CA/secret |
| ONLINE tetapi grafik lama | Timestamp, freshness, filter perangkat, rentang, worker ingestion dan kualitas waktu |
| Foto atau ekspor gagal | Respons HTTP, permission, rentang/snapshot dan batas ekspor; gunakan log request ID |

Instruksi ini berasal dari source/config repository. Koneksi VPS dan hardware nyata perlu diverifikasi pada deployment/perangkat masing-masing; contoh konfigurasi tidak membuktikan layanan publik sedang tersedia.
