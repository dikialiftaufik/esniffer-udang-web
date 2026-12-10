/**
 * Model lima kartu sensor dashboard: urutan, identitas, badge, gauge, baris
 * perubahan. Murni tanpa React agar aturan
 * tampilan dapat diuji tanpa DOM.
 */

import type { MessageKey } from "../../../client/i18n/translate.ts";
import {
  FRESHNESS_REFERENCE,
  MQ137_GAUGE_MAX,
} from "../../../shared/dataset/freshness-reference.ts";
import type { ChamberContext } from "../../../shared/telemetry/context.ts";
import type { RangeSummary } from "../../../shared/telemetry/summary.ts";
import { cardView, type CardBadge, type CardView } from "./card-view.ts";
import type { TimeWindow } from "./ranges.ts";
import { SERIES_KEYS, type SeriesKey } from "./series.ts";

/** Urutan kartu dari kiri ke kanan. */
export const CARD_ORDER = ["mq137", "mq136", "mq4", "temp", "hum"] as const satisfies readonly SeriesKey[];

export interface SensorCardMeta {
  key: SeriesKey;
  /** Nama tampil; nama sensor tidak diterjemahkan, kecuali Suhu dan Kelembapan. */
  name: string | { key: MessageKey };
  subtitleKey: MessageKey;
  /** Foto sensor di `/public`. */
  image: string;
  unit: string;
  /** Jumlah desimal angka kartu: gas 0, DHT 1. */
  decimals: number;
  /** Kelas warna di `theme.css` (`--c --t --tx2 --ic`). */
  colorClass: string;
}

export const SENSOR_CARDS: Record<SeriesKey, SensorCardMeta> = {
  mq136: {
    key: "mq136",
    name: "MQ-136",
    subtitleKey: "sensor.mq136Gas",
    image: "/mq136.png",
    unit: "ADC",
    decimals: 0,
    colorClass: "c-mq136",
  },
  mq4: {
    key: "mq4",
    name: "MQ-4",
    subtitleKey: "sensor.mq4Gas",
    image: "/mq4.png",
    unit: "ADC",
    decimals: 0,
    colorClass: "c-mq4",
  },
  mq137: {
    key: "mq137",
    name: "MQ-137",
    subtitleKey: "sensor.mq137Gas",
    image: "/mq137.png",
    unit: "ADC",
    decimals: 0,
    colorClass: "c-mq137",
  },
  hum: {
    key: "hum",
    name: { key: "sensor.hum" },
    subtitleKey: "sensor.humGas",
    image: "/dht22.png",
    unit: "% RH",
    decimals: 1,
    colorClass: "c-hum",
  },
  temp: {
    key: "temp",
    name: { key: "sensor.temp" },
    subtitleKey: "sensor.tempGas",
    image: "/dht22.png",
    unit: "°C",
    decimals: 1,
    colorClass: "c-temp",
  },
};

/** Lebar jendela median MQ-137 untuk status (sama dengan server). */
export const STATUS_WINDOW_MS = 30_000;

/**
 * Jendela sempit `[akhir − 30 dtk, akhir]` untuk median status. Ringkasan
 * rentang panjang jarang diambil ulang, jadi status memakai ringkasan sendiri
 * yang murah dan selalu segar.
 */
export function statusWindow(window: TimeWindow): TimeWindow {
  return { fromMs: window.toMs - STATUS_WINDOW_MS, toMs: window.toMs, anchor: window.anchor };
}

interface ReadingCell {
  quality?: string | null;
}

/** Kunci nilai pada pembacaan terbaru untuk tiap kunci seri. */
export const READING_KEY = {
  mq137: "mq137Raw",
  mq136: "mq136Raw",
  mq4: "mq4Raw",
  temp: "temperatureC",
  hum: "humidityPercent",
} as const satisfies Record<SeriesKey, string>;

/**
 * Kualitas pembacaan terbaru per sensor. Null = tidak ada pembacaan, atau
 * jendela riwayat yang tidak berakhir di pembacaan terbaru (kualitas "kini"
 * tidak berlaku untuk data lampau).
 */
export function latestQualities(
  values: Partial<Record<(typeof READING_KEY)[SeriesKey], ReadingCell>> | null | undefined,
  anchor: TimeWindow["anchor"],
): Record<SeriesKey, string | null> {
  const out = {} as Record<SeriesKey, string | null>;
  for (const key of SERIES_KEYS)
    out[key] = anchor === "pinned" ? null : (values?.[READING_KEY[key]]?.quality ?? null);
  return out;
}

/**
 * Keadaan satu ringkasan: belum diminta (`idle`, mis. menunggu /latest),
 * sedang dimuat tanpa data milik jendela ini (`loading`), gagal tanpa data
 * (`failed`), atau data tersedia (`ready`).
 */
export type SummaryState = "idle" | "loading" | "failed" | "ready";

/**
 * Keadaan dari hasil `useRangeSummary`. `errorWins`: galat membatalkan data
 * lama (dipakai ringkasan status, yang tidak boleh tampil basi); tanpa itu data
 * lama tetap dipakai walau pengambilan ulang gagal.
 */
export function summaryState(
  result: { hasData: boolean; isLoading: boolean; error: string | null },
  errorWins = false,
): SummaryState {
  if (errorWins && result.error) return "failed";
  if (result.hasData) return "ready";
  if (result.error) return "failed";
  return result.isLoading ? "loading" : "idle";
}

/** Badge kartu: status dari `cardView` ditambah dua keadaan pengambilan data. */
export type DisplayBadge = CardBadge | "loading" | "unavailable";
export type SensorCardView = Omit<CardView, "badge"> & { badge: DisplayBadge };

interface CardViewsInput {
  /** Null = belum termuat: semua kartu kosong ("—"), tidak pernah nol. */
  summary: RangeSummary | null;
  /** Keadaan ringkasan rentang; selain `ready` kartu tidak menampilkan angka. */
  rangeState: SummaryState;
  /** Median MQ-137 30 dtk dari ringkasan jendela sempit. */
  mq137Median30s: number | null;
  /** Keadaan ringkasan 30 dtk; selain `ready` status MQ-137 tidak boleh tampil. */
  statusState: SummaryState;
  quality: Record<SeriesKey, string | null>;
  context: ChamberContext | null;
  /** Akhir jendela halaman; status hanya bila sesi masih berjalan sesudahnya. */
  windowEndMs: number;
}

function placeholderView(badge: "loading" | "unavailable"): SensorCardView {
  return {
    value: null,
    change: null,
    direction: null,
    isLastValid: false,
    lastValidAt: null,
    badge,
    gaugePercent: null,
  };
}

/**
 * Kartu untuk satu keadaan data. Sedang dimuat atau gagal bukan "tidak ada
 * data": "Tidak ada data" hanya untuk hasil yang sudah termuat dan kosong. Saat
 * sesi aktif tetapi median 30 dtk belum ada (dimuat/gagal), MQ-137 tidak
 * menampilkan status, supaya median jendela lama atau yang basi tidak terbaca
 * sebagai kondisi sekarang.
 */
export function buildCardViews(input: CardViewsInput): Record<SeriesKey, SensorCardView> {
  const out = {} as Record<SeriesKey, SensorCardView>;
  const pending = input.rangeState === "loading" || input.rangeState === "idle";
  const blocked = pending || input.rangeState === "failed";
  const statusReady = input.statusState === "ready";
  for (const key of SERIES_KEYS) {
    if (blocked || !input.summary) {
      out[key] = placeholderView(pending ? "loading" : "unavailable");
      continue;
    }
    const metric = input.summary.metrics[key];
    const view = cardView({
      metric: key,
      summary: metric,
      quality: input.quality[key],
      context: input.context,
      mq137Median30s: statusReady ? input.mq137Median30s : null,
      windowEndMs: input.windowEndMs,
    });
    out[key] =
      key === "mq137" && !statusReady && view.badge === "noData" && metric.count > 0
        ? { ...view, badge: input.statusState === "failed" ? "unavailable" : "loading" }
        : view;
  }
  return out;
}

export type BadgeTone = "fresh" | "edible" | "spoiled" | "neutral" | "error";

export interface BadgeView {
  labelKey: MessageKey;
  /** Ikon di samping teks: status tidak pernah hanya lewat warna. */
  icon: "checkCircle" | "hourglass" | "xCircle" | "alert" | "dash";
  tone: BadgeTone;
}

const BADGES: Record<DisplayBadge, BadgeView> = {
  fresh: { labelKey: "status.fresh", icon: "checkCircle", tone: "fresh" },
  edible: { labelKey: "status.edible", icon: "hourglass", tone: "edible" },
  spoiled: { labelKey: "status.spoiled", icon: "xCircle", tone: "spoiled" },
  none: { labelKey: "status.noSample", icon: "dash", tone: "neutral" },
  sensorError: { labelKey: "status.sensorError", icon: "alert", tone: "error" },
  noData: { labelKey: "status.noData", icon: "dash", tone: "neutral" },
  loading: { labelKey: "card.loading", icon: "dash", tone: "neutral" },
  unavailable: { labelKey: "card.unavailable", icon: "alert", tone: "neutral" },
};

export function badgeView(badge: DisplayBadge): BadgeView {
  return BADGES[badge];
}

export interface ChangeView {
  direction: "up" | "down" | "flat";
  sign: "+" | "−" | "";
  /** Besar perubahan, nilai mutlak. */
  magnitude: number;
}

/**
 * Perubahan untuk baris kartu. Selisih yang membulat ke 0 pada `decimals`
 * dianggap datar, supaya tidak tampil panah naik dengan angka "0".
 */
export function changeView(change: number | null, decimals: number): ChangeView | null {
  if (change === null || !Number.isFinite(change)) return null;
  const magnitude = Math.abs(change);
  if (Number(magnitude.toFixed(decimals)) === 0)
    return { direction: "flat", sign: "", magnitude: 0 };
  return change > 0
    ? { direction: "up", sign: "+", magnitude }
    : { direction: "down", sign: "−", magnitude };
}

export interface GaugeZones {
  /** Lebar tiap zona (persen dari skala gauge), jumlahnya 100. */
  fresh: number;
  edible: number;
  spoiled: number;
}

/** Zona gauge dari ambang MQ-137 (sama untuk kedua kondisi simpan). */
export function gaugeZones(): GaugeZones {
  const { fresh, edible } = FRESHNESS_REFERENCE.ROOM_TEMP.mq137;
  const freshEnd = (fresh?.max ?? 0) / MQ137_GAUGE_MAX;
  const edibleEnd = (edible?.max ?? 0) / MQ137_GAUGE_MAX;
  return {
    fresh: freshEnd * 100,
    edible: (edibleEnd - freshEnd) * 100,
    spoiled: (1 - edibleEnd) * 100,
  };
}
