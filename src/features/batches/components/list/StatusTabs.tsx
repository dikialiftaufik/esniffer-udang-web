"use client";

import { useI18n } from "../../../../client/i18n/I18nProvider";
import { formatNumber } from "../../../../client/i18n/format";
import { LIST_STATUSES, type ListStatus } from "../../../../shared/dataset/batch-list.ts";

export default function StatusTabs({
  status,
  counts,
  onChange,
}: {
  status: ListStatus;
  /** null selama belum dimuat: angka tidak ditebak. */
  counts: Record<ListStatus, number> | null;
  onChange: (status: ListStatus) => void;
}) {
  const { t, locale } = useI18n();
  return (
    <div role="group" aria-label={t("batchList.statusFilter")} className="flex gap-2 border-b border-[var(--bd)]">
      {LIST_STATUSES.map((value) => (
        <button
          key={value}
          type="button"
          aria-pressed={status === value}
          onClick={() => onChange(value)}
          className="-mb-px inline-flex h-10 cursor-pointer items-center gap-2 whitespace-nowrap border-b-2 border-transparent px-4 text-sm font-semibold leading-5 text-[var(--mu)] hover:bg-[var(--hov)] aria-pressed:border-[var(--navontx)] aria-pressed:text-[var(--navontx)]"
        >
          {t(`batchList.${value}`)}
          <span className="rounded-lg bg-[var(--st)] px-2 text-xs leading-4 text-[var(--tx)]">
            {counts ? formatNumber(locale, counts[value], 0) : "—"}
          </span>
        </button>
      ))}
    </div>
  );
}
