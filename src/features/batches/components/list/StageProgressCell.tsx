"use client";

import { useI18n } from "../../../../client/i18n/I18nProvider";
import type { StageProgress } from "../../../../shared/dataset/batch-list.ts";
import { progressCaption } from "../../client/batch-list.ts";

/** Bar progress satu pengujian + keterangan di bawahnya bila belum selesai. */
export default function StageProgressCell({ progress, label }: { progress: StageProgress; label: string }) {
  const { t } = useI18n();
  const caption = progressCaption(progress);
  const note =
    caption === null
      ? null
      : caption.kind === "running"
        ? t("batchList.running", { stage: caption.stage })
        : caption.kind === "count"
          ? t("batchList.count", { done: caption.done, total: caption.total })
          : t(caption.kind === "untested" ? "batchList.untested" : "batchList.notStarted");

  return (
    <div className="flex flex-col gap-1">
      {caption?.kind === "untested" ? (
        <span aria-hidden="true" className="leading-5 text-[var(--mu)]">—</span>
      ) : (
        <div className="flex items-center gap-2">
          <div
            role="progressbar"
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress.percent}
            className="h-2 w-24 shrink-0 overflow-hidden rounded-full bg-[var(--bd)]"
          >
            <div className="h-full rounded-full bg-[var(--onbd)]" style={{ width: `${progress.percent}%` }} />
          </div>
          <span className="v2-mono text-sm font-medium leading-5 text-[var(--tx)]">{progress.percent}%</span>
        </div>
      )}
      {note && <span className="text-xs leading-4 text-[var(--mu)]">{note}</span>}
    </div>
  );
}
