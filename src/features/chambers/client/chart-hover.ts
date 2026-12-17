/**
 * Waktu titik yang sedang diperiksa (hover/ketuk) di grafik. Disimpan di luar
 * state React supaya gerakan mouse tidak merender ulang `SensorChart` (Recharts
 * dengan ribuan titik); hanya `ChartReadout` yang berlangganan.
 */

export interface HoverStore {
  get(): number | null;
  /** Mengubah nilai; tidak memberi tahu bila nilainya sama. */
  set(ts: number | null): void;
  subscribe(listener: () => void): () => void;
}

export function createHoverStore(): HoverStore {
  let value: number | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(ts) {
      if (ts === value) return;
      value = ts;
      for (const listener of [...listeners]) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export interface HoverRange {
  /** Waktu titik data pertama/terakhir yang tampak; null = tidak ada data. */
  firstTs: number | null;
  lastTs: number | null;
  /** Batas "sekarang"/ujung jendela; di kanannya ruang kosong. */
  nowMs: number;
  /** Seberapa jauh dari titik data terdekat masih dianggap "di atas data". */
  toleranceMs: number;
}

/**
 * Waktu yang boleh dibaca dari hover, atau null bila kursor ada di ruang kosong
 * (kanan batas "sekarang", sebelum data pertama, atau setelah data berhenti):
 * di sana tooltip, garis bidik, dan panel nilai tidak boleh menampilkan angka.
 */
export function hoverTarget(ts: number, range: HoverRange): number | null {
  const { firstTs, lastTs, nowMs, toleranceMs } = range;
  if (firstTs === null || lastTs === null) return null;
  if (ts > nowMs || ts < firstTs - toleranceMs || ts > lastTs + toleranceMs) return null;
  return ts;
}

/** Waktu titik yang sedang diperiksa dari state mouse/sentuh Recharts. */
export function hoveredTs(state: unknown, points: readonly { ts: number }[]): number | null {
  const s = state as { activeLabel?: unknown; activeIndex?: unknown; activeTooltipIndex?: unknown } | null;
  const label = Number(s?.activeLabel);
  if (s?.activeLabel !== undefined && Number.isFinite(label)) return label;
  const index = Number(s?.activeTooltipIndex ?? s?.activeIndex);
  return Number.isInteger(index) && points[index] ? points[index].ts : null;
}
