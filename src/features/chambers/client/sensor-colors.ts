/**
 * Identitas warna sensor — satu warna per sensor, dipakai sama di kartu, garis
 * grafik, legenda, dan tabel (handbook design system §5.2, palet Okabe-Ito).
 *
 * `line`  warna garis/ikon di permukaan gelap: nilai hex yang diminta pemilik
 *         produk (kolom "Garis/ikon" design system).
 * `text`  varian teks unit untuk permukaan gelap. Dipakai untuk teks kecil
 *         (legenda, unit) karena warna `line` hanya lolos 3:1 — batas komponen
 *         grafis, bukan batas teks (WCAG 2.2 butuh 4,5:1 untuk teks biasa).
 * `onDark` varian garis/ikon tema gelap dari design system, cadangan bila garis
 *         perlu kontras lebih tinggi di permukaan gelap.
 */

export interface SensorColor {
  /** Nama warna pada design system. */
  readonly name: string;
  /** Garis grafik, dot kartu, dan ikon legenda. */
  readonly line: string;
  /** Teks unit/label di atas permukaan gelap (kontras ≥ 4,5:1). */
  readonly text: string;
  /** Varian garis/ikon tema gelap design system. */
  readonly onDark: string;
}

export const SENSOR_COLORS = {
  mq137: { name: "Pink", line: "#D4579A", text: "#F0B0CE", onDark: "#D985B3" },
  mq136: { name: "Orange", line: "#B87500", text: "#FFC24D", onDark: "#E69F00" },
  mq4: { name: "Bluish green", line: "#00996F", text: "#4FD1A8", onDark: "#009E73" },
  temperature: {
    name: "Vermilion",
    line: "#9A4300",
    text: "#FF9A5C",
    onDark: "#D55E00",
  },
  humidity: { name: "Blue", line: "#0072B2", text: "#7CC0EE", onDark: "#1F86C7" },
} as const satisfies Record<string, SensorColor>;

export type SensorColorKey = keyof typeof SENSOR_COLORS;

/** Warna gas per kunci seri grafik. */
export const GAS_COLORS = {
  mq137: SENSOR_COLORS.mq137,
  mq136: SENSOR_COLORS.mq136,
  mq4: SENSOR_COLORS.mq4,
} as const;
