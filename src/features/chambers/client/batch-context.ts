import type { MessageKey } from "../../../client/i18n/translate.ts";
import type { StorageKind } from "../../../shared/dataset/freshness-reference.ts";
import type { ChamberContext } from "../../../shared/telemetry/context.ts";
import type { TimeWindow } from "./ranges.ts";

export interface StripGroup {
  storageCondition: StorageKind;
  /** Lencana teks (status tidak hanya lewat warna). */
  badge: "SR" | "SD";
  nameKey: MessageKey;
  /** Grup yang sesi pengukurannya sedang berjalan. */
  active: boolean;
  stageNumber: number;
  timepointCode: string;
}

export type StripView =
  | { kind: "none" }
  | {
      kind: "batch";
      batchId: string;
      href: string;
      /** Null bila asal pasar kosong (tampil sebagai "—"). */
      marketSource: string | null;
      groups: StripGroup[];
    };

const GROUPS: Record<StorageKind, Pick<StripGroup, "badge" | "nameKey">> = {
  ROOM_TEMP: { badge: "SR", nameKey: "context.roomTemp" },
  COLD: { badge: "SD", nameKey: "context.cold" },
};

/** Suhu ruang lebih dulu, dingin kemudian. */
const GROUP_ORDER: StorageKind[] = ["ROOM_TEMP", "COLD"];

/**
 * Waktu konteks strip; null = sekarang. Hanya mode riwayat yang memakai waktu
 * lalu: jendela live yang berhenti di data terakhir tetap menilai sekarang,
 * supaya sesi yang sudah selesai tidak tampil "sedang diuji".
 */
export function contextAtMs(window: TimeWindow): number | null {
  return window.anchor === "pinned" ? window.toMs : null;
}

/**
 * Bentuk strip batch dari konteks chamber. Batch, lokasi, dan tahap hanya
 * tampil saat ada sesi pengukuran yang berjalan; tanpa sesi, batch terakhir
 * bukan kondisi ruang deteksi sekarang, jadi strip menyatakan tidak ada pengujian.
 */
export function stripView(context: ChamberContext): StripView {
  const batch = context.batch;
  const session = context.activeSession;
  if (!batch || !session) return { kind: "none" };
  const groups = [...context.groups]
    .sort(
      (a, b) =>
        GROUP_ORDER.indexOf(a.storageCondition) - GROUP_ORDER.indexOf(b.storageCondition),
    )
    .map((group) => ({
      ...GROUPS[group.storageCondition],
      ...group,
      active: group.storageCondition === session.storageCondition,
    }));
  return {
    kind: "batch",
    batchId: batch.batchId,
    href: `/batches/${encodeURIComponent(batch.batchId)}`,
    marketSource: batch.marketSource.trim() === "" ? null : batch.marketSource,
    groups,
  };
}
