"use client";

import type { KeyboardEvent } from "react";
import { hourLabel } from "../../client/date-range";
import { useI18n } from "../../client/i18n/I18nProvider";

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);

const OPTION =
  "flex h-10 w-full shrink-0 cursor-pointer items-center justify-center rounded-lg text-sm font-medium text-[var(--tx)] hover:bg-[var(--hov)] aria-checked:bg-[var(--navontx)] aria-checked:font-bold aria-checked:text-[var(--nav)]";

/** Panah atas/bawah memindahkan pilihan di dalam satu kolom (pola radiogroup). */
function move(event: KeyboardEvent<HTMLDivElement>, value: number, count: number, onPick: (next: number) => void) {
  const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
  if (!step) return;
  event.preventDefault();
  const next = (value + step + count) % count;
  onPick(next);
  event.currentTarget.querySelectorAll<HTMLElement>("[role='radio']")[next]?.focus();
}

/** Kolom jam dan menit yang digulir; pengganti dropdown pada pemilih tanggal+jam. */
export default function TimeColumns({
  hour,
  minute,
  onChange,
}: {
  hour: number;
  minute: number;
  onChange: (hour: number, minute: number) => void;
}) {
  const { t, locale } = useI18n();
  const columns = [
    { name: t("picker.hour"), values: HOURS, value: hour, text: (h: number) => hourLabel(h, locale), pick: (h: number) => onChange(h, minute) },
    { name: t("picker.minute"), values: MINUTES, value: minute, text: (m: number) => String(m).padStart(2, "0"), pick: (m: number) => onChange(hour, m) },
  ];
  return (
    <div className="flex gap-2">
      {columns.map((column) => (
        <div key={column.name} className="flex flex-1 flex-col gap-2 md:w-16 md:flex-none">
          <span aria-hidden="true" className="flex h-10 items-center justify-center text-sm font-semibold capitalize text-[var(--mu)]">
            {column.name}
          </span>
          <div
            role="radiogroup"
            aria-label={column.name}
            data-time-column
            onKeyDown={(e) => move(e, column.value, column.values.length, column.pick)}
            className="relative flex h-60 flex-col gap-1 overflow-y-auto md:h-0 md:grow"
          >
            {column.values.map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={value === column.value}
                tabIndex={value === column.value ? 0 : -1}
                onClick={() => column.pick(value)}
                className={`${OPTION} v2-mono`}
              >
                {column.text(value)}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
