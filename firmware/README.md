# Firmware ESP32-S3 dan Nextion

Sketch yang dibagikan berada di `firmware/E_Sniffer_ESP32/E_Sniffer_ESP32.ino`. Nama folder dan file utama sama agar Arduino IDE dapat membuka sketch. Firmware mengirim telemetry/status MQTT schema v1, menerima application ACK dan memverifikasi TLS broker; algoritma sensor serta nama komponen Nextion dipertahankan.

## Setup

1. Pasang board package **esp32 by Espressif Systems**, lalu pilih **ESP32S3 Dev Module** sesuai perangkat.
2. Pasang **DHT sensor library by Adafruit**, **Adafruit Unified Sensor**, **ArduinoJson 7**, dan **MQTT by Joel Gaehwiler / 256dpi (arduino-mqtt >= 2.5.2)**.
3. Salin `firmware/E_Sniffer_ESP32/config.example.h` ke `firmware/E_Sniffer_ESP32/config.h`.
4. Isi SSID/password Wi-Fi, broker/port, device ID, password MQTT dan public root CA sesuai deployment pada `config.h` lokal.
5. Buka sketch, verifikasi/compile, lalu upload ke board. Periksa output serial dan status alat di dashboard.

`config.h` diabaikan Git dan seluruh firmware dikecualikan dari image web/worker. Jangan mengedit credential dalam template yang dilacak. CA publik pada contoh adalah trust anchor, bukan private key; server broker harus menyediakan fullchain dan hostname yang sesuai sertifikat. Jangan menonaktifkan verifikasi TLS.

Untuk koneksi hotspot/modem dan pemisahan host web dari broker, baca [panduan perangkat](../handbook/device-setup.md). Kontrak ingestion dan lokasi handler dijelaskan di [arsitektur](../handbook/architecture.md).

Compile membutuhkan toolchain Arduino beserta board/library di atas. Pengujian sensor, Nextion dan koneksi perangkat nyata memerlukan hardware; keberhasilan build web tidak membuktikan firmware sudah diuji pada alat.
