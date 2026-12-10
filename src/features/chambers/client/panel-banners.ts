/**
 * Banner di panel grafik: koneksi server bermasalah,
 * alat tanpa pasangan chamber, dan sensor DHT gagal. Semua banner halaman lama
 * dipertahankan; urutannya tetap. Murni tanpa React, teks lewat kunci kamus.
 */

import type { TextRef } from "./panel-view.ts";
import { displayCaption, type SensorDisplay } from "./sensor-display.ts";

export interface PanelBanner {
  id: "degraded" | "ingest" | "dht";
  /** Nada warna; setiap banner juga punya ikon dan teks (status tidak hanya warna). */
  tone: "off" | "warn" | "danger";
  role: "status" | "alert";
  /** Kalimat-kalimat banner, ditampilkan berurutan. */
  parts: TextRef[];
  /** Tombol "Lihat riwayat" pada banner offline. */
  action: "browse-history" | null;
}

interface QualityCell {
  quality?: string | null;
}

/**
 * Banner DHT-22 gagal (suhu atau kelembapan `SENSOR_ERROR`): sebut waktu data
 * valid terakhir suhu bila ada, jelaskan angka redup di kartu atau "—", dan
 * langkah pemeriksaan. Null bila DHT tidak error.
 */
export function dhtBanner(a: {
  values: { temperatureC?: QualityCell; humidityPercent?: QualityCell } | null | undefined;
  temperature: SensorDisplay;
  humidity: SensorDisplay;
}): PanelBanner | null {
  const failed =
    a.values?.temperatureC?.quality === "SENSOR_ERROR" ||
    a.values?.humidityPercent?.quality === "SENSOR_ERROR";
  if (!failed) return null;
  const time = a.temperature.isLastValid ? displayCaption(a.temperature) : null;
  const dimmed = a.temperature.isLastValid || a.humidity.isLastValid;
  return {
    id: "dht",
    tone: "danger",
    role: "status",
    parts: [
      time ? { key: "panel.dhtFailedSince", params: { time } } : { key: "panel.dhtFailed", params: {} },
      { key: dimmed ? "panel.dhtDimmed" : "panel.dhtNoValid", params: {} },
      { key: "panel.dhtCheck", params: {} },
    ],
    action: null,
  };
}

interface PanelBannersInput {
  /** Poller /latest gagal dan memakai data lama. */
  isDegraded: boolean;
  /** Jumlah pesan ditolak (`useIngestWarning`). */
  ingestRejected: number | null;
  dht: PanelBanner | null;
}

/**
 * Status offline tidak lagi jadi banner: chip koneksi dan catatan mode di
 * kepala panel sudah menyebutnya (banner hanya mengulang informasi yang sama).
 */
export function panelBanners(a: PanelBannersInput): PanelBanner[] {
  const banners: PanelBanner[] = [];
  if (a.isDegraded)
    banners.push({
      id: "degraded",
      tone: "warn",
      role: "status",
      parts: [{ key: "panel.degraded", params: {} }],
      action: null,
    });
  if (a.ingestRejected !== null && a.ingestRejected > 0)
    banners.push({
      id: "ingest",
      tone: "danger",
      role: "alert",
      parts: [{ key: "panel.ingestWarning", params: { count: a.ingestRejected } }],
      action: null,
    });
  if (a.dht) banners.push(a.dht);
  return banners;
}
