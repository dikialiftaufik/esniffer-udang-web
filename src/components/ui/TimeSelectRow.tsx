"use client";

import { useI18n } from "../../client/i18n/I18nProvider";
import { hourLabel } from "../../client/date-range";
import { SELECT } from "./controls";

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);

/** Baris jam dan menit (awal atau akhir) pada pemilih rentang. */
export default function TimeSelectRow({
  label,
  hour,
  minute,
  onChange,
}: {
  label: string;
  hour: number;
  minute: number;
  onChange: (hour: number, minute: number) => void;
}) {
  const { t, locale } = useI18n();
  return (
    <fieldset className="m-0 flex items-center gap-2 border-0 p-0">
      <legend className="float-left mr-1 w-14 text-sm font-semibold text-[var(--mu)]">{label}</legend>
      <select
        aria-label={`${label} · ${t("picker.hour")}`}
        value={hour}
        onChange={(e) => onChange(Number(e.target.value), minute)}
        className={`${SELECT} v2-mono`}
      >
        {HOURS.map((h) => (
          <option key={h} value={h}>
            {hourLabel(h, locale)}
          </option>
        ))}
      </select>
      <span aria-hidden="true" className="font-bold text-[var(--mu)]">:</span>
      <select
        aria-label={`${label} · ${t("picker.minute")}`}
        value={minute}
        onChange={(e) => onChange(hour, Number(e.target.value))}
        className={`${SELECT} v2-mono`}
      >
        {MINUTES.map((m) => (
          <option key={m} value={m}>
            {String(m).padStart(2, "0")}
          </option>
        ))}
      </select>
    </fieldset>
  );
}
