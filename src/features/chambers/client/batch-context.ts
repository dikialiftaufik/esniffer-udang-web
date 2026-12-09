import type { MessageKey } from "../../../client/i18n/translate.ts";
import type { StorageKind } from "../../../shared/dataset/freshness-reference.ts";
import type { ChamberContext } from "../../../shared/telemetry/context.ts";

export interface StripGroup {
  storageCondition: StorageKind;
  /** Lencana teks (status tidak hanya lewat warna). */
  badge: "SR" | "SD";
  nameKey: MessageKey;
  stageNumber: number;
  timepointCode: string;
}

export type StripView =
  | { kind: "none" }
  | {
      kind: "batch";
      /** Batch terkunci sudah selesai, jadi bukan lagi yang "berjalan". */
      labelKey: "context.batch" | "context.lastBatch";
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

/** Bentuk strip batch dari konteks chamber: label, tautan, dan grup berurutan. */
export function stripView(context: ChamberContext): StripView {
  const batch = context.batch;
  if (!batch) return { kind: "none" };
  const groups = [...context.groups]
    .sort(
      (a, b) =>
        GROUP_ORDER.indexOf(a.storageCondition) - GROUP_ORDER.indexOf(b.storageCondition),
    )
    .map((group) => ({ ...GROUPS[group.storageCondition], ...group }));
  return {
    kind: "batch",
    labelKey: batch.locked ? "context.lastBatch" : "context.batch",
    batchId: batch.batchId,
    href: `/batches/${encodeURIComponent(batch.batchId)}`,
    marketSource: batch.marketSource.trim() === "" ? null : batch.marketSource,
    groups,
  };
}
