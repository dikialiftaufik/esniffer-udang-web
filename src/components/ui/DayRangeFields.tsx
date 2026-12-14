"use client";

import { useI18n } from "../../client/i18n/I18nProvider";
import { dayRangeText, type CalendarDay } from "../../client/date-range";

export type RangeField = "start" | "end";

/** Dua kolom "Tanggal mulai" dan "Tanggal selesai"; yang aktif diisi klik kalender berikutnya. */
export default function DayRangeFields({
  start,
  end,
  active,
  onSelect,
}: {
  start: CalendarDay | null;
  end: CalendarDay | null;
  active: RangeField;
  onSelect: (field: RangeField) => void;
}) {
  const { t, locale } = useI18n();
  const fields = [
    { field: "start", label: t("picker.startDate"), day: start },
    { field: "end", label: t("picker.endDate"), day: end },
  ] as const;

  return (
    <div className="grid grid-cols-2 gap-2">
      {fields.map(({ field, label, day }) => (
        <button
          key={field}
          type="button"
          aria-pressed={active === field}
          onClick={() => onSelect(field)}
          className="flex cursor-pointer flex-col items-start rounded-lg border border-[var(--ctl)] bg-[var(--inp)] px-4 py-2 text-left aria-pressed:border-[var(--navontx)] aria-pressed:bg-[var(--navon)]"
        >
          <span className="text-xs font-semibold leading-4 text-[var(--mu)]">{label}</span>
          <span className="v2-mono text-sm font-semibold leading-5 text-[var(--tx)]">
            {day ? dayRangeText(day, day, locale) : "—"}
          </span>
        </button>
      ))}
    </div>
  );
}
