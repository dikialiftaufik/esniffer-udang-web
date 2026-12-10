"use client";

import { useEffect, useId, useState } from "react";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import type { MessageKey } from "../../../../client/i18n/translate";
import { Icon } from "../../../../components/shell/dashboard/icons";
import { panel } from "../../../../components/shell/dashboard/styles";
import { useMenu } from "../../../../components/shell/dashboard/useMenu";
import {
  checkRange,
  dayKey,
  hourLabel,
  monthGrid,
  presetRange,
  PRESETS,
  rangeButtonText,
  sameDay,
  wibMs,
  wibParts,
  type CalendarDay,
  type PresetKey,
} from "../../client/date-range";
import { BUTTON, BUTTON_ICON, BUTTON_PRIMARY, CONTROL_ICON, SELECT } from "./controls";

export interface DateRangePickerProps {
  fromMs: number;
  toMs: number;
  /** Jam server; hari sesudahnya tidak bisa dipilih. */
  nowMs: number;
  onApply: (fromMs: number, toMs: number) => void;
}

interface Draft {
  start: CalendarDay | null;
  end: CalendarDay | null;
  startHour: number;
  startMinute: number;
  endHour: number;
  endMinute: number;
  preset: PresetKey | null;
}

function draftOf(fromMs: number, toMs: number, preset: PresetKey | null = null): Draft {
  const a = wibParts(fromMs);
  const b = wibParts(toMs);
  return {
    start: { year: a.year, month: a.month, day: a.day },
    end: { year: b.year, month: b.month, day: b.day },
    startHour: a.hour,
    startMinute: a.minute,
    endHour: b.hour,
    endMinute: b.minute,
    preset,
  };
}

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);
const NAV_BUTTON = BUTTON_ICON;

/**
 * Pemilih rentang tanggal + jam (WIB) mode riwayat: preset di kiri, kalender
 * bulan untuk memilih tanggal awal lalu akhir, dan jam awal/akhir di bawahnya
 * (24 jam dalam bahasa Indonesia, AM/PM dalam bahasa Inggris). Rentang baru
 * diterapkan lewat "Terapkan".
 */
export default function DateRangePicker({ fromMs, toMs, nowMs, onApply }: DateRangePickerProps) {
  const { t, locale } = useI18n();
  const { isOpen, toggle, close, rootRef, triggerRef, panelRef } = useMenu({
    closeOnTab: false,
    focusFirst: false,
  });
  const weekStartsOn: 0 | 1 = locale === "id" ? 1 : 0;
  const titleId = useId();
  const errorId = useId();
  const [draft, setDraft] = useState<Draft>(() => draftOf(fromMs, toMs));
  const [view, setView] = useState(() => {
    const p = wibParts(toMs);
    return { year: p.year, month: p.month };
  });
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);

  // Dialog: fokus pindah ke preset terpilih (atau tombol pertama) saat dibuka.
  useEffect(() => {
    if (isOpen)
      panelRef.current?.querySelector<HTMLElement>("li [aria-pressed='true'],button")?.focus();
  }, [isOpen, panelRef]);

  // Saat dibuka, draf mulai dari rentang yang sedang tampil.
  const openOrClose = () => {
    if (!isOpen) {
      setDraft(draftOf(fromMs, toMs));
      const p = wibParts(toMs);
      setView({ year: p.year, month: p.month });
      setErrorKey(null);
    }
    toggle();
  };

  const today = wibParts(nowMs);
  const todayKey = dayKey(today);
  const monthName = new Intl.DateTimeFormat(locale === "id" ? "id-ID" : "en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(Date.UTC(view.year, view.month, 1));
  const weekdayNames = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(locale === "id" ? "id-ID" : "en-US", { weekday: "short", timeZone: "UTC" })
      // 4 Jan 1970 adalah Minggu.
      .format(Date.UTC(1970, 0, 4 + ((i + weekStartsOn) % 7))),
  );
  const fullDate = new Intl.DateTimeFormat(locale === "id" ? "id-ID" : "en-US", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const canGoForward = view.year * 12 + view.month < today.year * 12 + today.month;

  const shiftMonth = (delta: number) => {
    const m = view.month + delta;
    setView({ year: view.year + Math.floor(m / 12), month: ((m % 12) + 12) % 12 });
  };

  const pickDay = (day: CalendarDay) => {
    setErrorKey(null);
    setDraft((d) => {
      // Klik pertama (atau sesudah rentang lengkap) = tanggal awal baru.
      if (!d.start || d.end) return { ...d, start: day, end: null, preset: null };
      if (dayKey(day) < dayKey(d.start)) return { ...d, start: day, end: d.start, preset: null };
      return { ...d, end: day, preset: null };
    });
  };

  const pickPreset = (key: PresetKey) => {
    const range = presetRange(key, nowMs, weekStartsOn);
    setDraft(draftOf(range.fromMs, range.toMs, key));
    const p = wibParts(range.toMs);
    setView({ year: p.year, month: p.month });
    setErrorKey(null);
  };

  const apply = () => {
    if (!draft.start) return setErrorKey("picker.errorIncomplete");
    const end = draft.end ?? draft.start;
    const from = wibMs(draft.start.year, draft.start.month, draft.start.day, draft.startHour, draft.startMinute);
    const to = wibMs(end.year, end.month, end.day, draft.endHour, draft.endMinute);
    const result = checkRange(from, to, nowMs);
    if ("errorKey" in result) return setErrorKey(result.errorKey);
    onApply(result.fromMs, result.toMs);
    close(true);
  };

  const startKey = draft.start ? dayKey(draft.start) : null;
  const endKey = draft.end ? dayKey(draft.end) : startKey;

  const timeRow = (
    label: string,
    hour: number,
    minute: number,
    set: (hour: number, minute: number) => void,
  ) => (
    <fieldset className="m-0 flex items-center gap-2 border-0 p-0">
      <legend className="float-left mr-1 w-14 text-sm font-semibold text-[var(--mu)]">{label}</legend>
      <select
        aria-label={`${label} · ${t("picker.hour")}`}
        value={hour}
        onChange={(e) => set(Number(e.target.value), minute)}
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
        onChange={(e) => set(hour, Number(e.target.value))}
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

  return (
    <div className="relative" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        onClick={openOrClose}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label={`${t("picker.label")}: ${rangeButtonText(fromMs, toMs, locale)} WIB`}
        className={`${BUTTON} v2-mono max-sm:h-auto max-sm:min-h-10 max-sm:w-full max-sm:justify-start max-sm:whitespace-normal max-sm:py-2 max-sm:text-left`}
      >
        <Icon name="calendar" size={CONTROL_ICON} className="shrink-0" />
        <span>{rangeButtonText(fromMs, toMs, locale)}</span>
        <span className="text-[var(--mu)]">WIB</span>
      </button>

      {isOpen && (
        <div
          ref={panelRef}
          role="dialog"
          aria-labelledby={titleId}
          className={`${panel} left-0 top-12 flex w-[600px] flex-col overflow-hidden max-sm:fixed max-sm:inset-x-2 max-sm:bottom-2 max-sm:top-auto max-sm:max-h-[calc(100dvh-16px)] max-sm:w-auto max-sm:overflow-y-auto`}
        >
          <h3 id={titleId} className="sr-only">
            {t("picker.label")}
          </h3>
          {/* Ponsel: preset menjadi deretan chip yang digeser ke samping di atas kalender. */}
          <div className="flex min-h-0 max-sm:flex-col">
            <ul className="m-0 flex w-48 shrink-0 list-none flex-col gap-0.5 border-r border-[var(--bd)] p-2 max-sm:w-auto max-sm:flex-row max-sm:gap-2 max-sm:overflow-x-auto max-sm:border-b max-sm:border-r-0">
              {PRESETS.map((preset) => (
                <li key={preset.key} className="max-sm:shrink-0">
                  <button
                    type="button"
                    aria-pressed={draft.preset === preset.key}
                    onClick={() => pickPreset(preset.key)}
                    className="flex h-10 w-full cursor-pointer items-center whitespace-nowrap rounded-lg px-3 text-left text-sm font-medium text-[var(--tx)] hover:bg-[var(--hov)] max-sm:border max-sm:border-[var(--bd)] aria-pressed:bg-[var(--navon)] aria-pressed:font-semibold aria-pressed:text-[var(--navontx)]"
                  >
                    {t(preset.labelKey)}
                  </button>
                </li>
              ))}
            </ul>

            <div className="flex flex-1 flex-col gap-2 p-3">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  aria-label={t("picker.previousMonth")}
                  className={NAV_BUTTON}
                >
                  <Icon name="chevronLeft" size={CONTROL_ICON} />
                </button>
                <span aria-live="polite" className="text-base font-bold capitalize text-[var(--tx)]">
                  {monthName}
                </span>
                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  disabled={!canGoForward}
                  aria-label={t("picker.nextMonth")}
                  className={NAV_BUTTON}
                >
                  <Icon name="chevronRight" size={CONTROL_ICON} />
                </button>
              </div>

              <div className="grid grid-cols-7 gap-y-1 text-center">
                {weekdayNames.map((name) => (
                  <span key={name} aria-hidden="true" className="py-1 text-xs font-semibold text-[var(--mu)]">
                    {name}
                  </span>
                ))}
                {monthGrid(view.year, view.month, weekStartsOn).map((cell) => {
                  const key = dayKey(cell);
                  const future = key > todayKey;
                  const isEdge = sameDay(cell, draft.start) || sameDay(cell, draft.end);
                  const inRange =
                    startKey !== null && endKey !== null && key > startKey && key < endKey;
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={future}
                      aria-pressed={isEdge || inRange}
                      aria-current={key === todayKey ? "date" : undefined}
                      aria-label={fullDate.format(Date.UTC(cell.year, cell.month, cell.day))}
                      onClick={() => pickDay(cell)}
                      className={`h-10 cursor-pointer text-sm font-medium disabled:cursor-not-allowed disabled:opacity-35 ${
                        isEdge
                          ? "rounded-lg bg-[var(--navontx)] font-bold text-[var(--nav)]"
                          : inRange
                            ? "bg-[var(--navon)] text-[var(--navontx)]"
                            : `rounded-lg hover:bg-[var(--hov)] ${cell.inMonth ? "text-[var(--tx)]" : "text-[var(--mu)]"}`
                      } ${key === todayKey && !isEdge ? "underline decoration-2 underline-offset-4" : ""}`}
                    >
                      {cell.day}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--bd)] px-4 py-3">
            <div className="flex flex-col gap-2">
              {timeRow(t("picker.start"), draft.startHour, draft.startMinute, (h, m) =>
                setDraft((d) => ({ ...d, startHour: h, startMinute: m, preset: null })),
              )}
              {timeRow(t("picker.end"), draft.endHour, draft.endMinute, (h, m) =>
                setDraft((d) => ({ ...d, endHour: h, endMinute: m, preset: null })),
              )}
            </div>
            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center sm:self-end">
              <button
                type="button"
                onClick={() => close(true)}
                className={BUTTON}
              >
                {t("picker.cancel")}
              </button>
              <button
                type="button"
                onClick={apply}
                aria-describedby={errorKey ? errorId : undefined}
                className={BUTTON_PRIMARY}
              >
                {t("picker.apply")}
              </button>
            </div>
            {errorKey && (
              <p id={errorId} role="alert" className="m-0 basis-full text-sm font-semibold text-[var(--danger)]">
                {t(errorKey)}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
