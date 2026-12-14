"use client";

import { useEffect, useId, useState } from "react";
import { useI18n } from "../../client/i18n/I18nProvider";
import type { MessageKey } from "../../client/i18n/translate";
import { Icon } from "../shell/dashboard/icons";
import { panel } from "../shell/dashboard/styles";
import { useMenu } from "../shell/dashboard/useMenu";
import {
  checkRange,
  dayKey,
  dayRangeText,
  isoDay,
  monthGrid,
  parseIsoDay,
  presetRange,
  PRESETS,
  rangeButtonText,
  sameDay,
  wibMs,
  wibParts,
  type CalendarDay,
  type PresetKey,
} from "../../client/date-range";
import { BUTTON, BUTTON_ICON, BUTTON_PRIMARY, CONTROL_ICON } from "./controls";
import TimeSelectRow from "./TimeSelectRow";
import DayRangeFields, { type RangeField } from "./DayRangeFields";

interface TimeRangeProps {
  dateOnly?: false;
  fromMs: number;
  toMs: number;
  /** Jam server; hari sesudahnya tidak bisa dipilih. */
  nowMs: number;
  onApply: (fromMs: number, toMs: number) => void;
}

/** Rentang hari kalender tanpa jam (filter tanggal daftar Kelompok). */
interface DateOnlyProps {
  dateOnly: true;
  /** `YYYY-MM-DD`; keduanya null = tanpa filter. */
  from: string | null;
  to: string | null;
  nowMs: number;
  onApply: (from: string, to: string) => void;
  onClear: () => void;
}

export type DateRangePickerProps = TimeRangeProps | DateOnlyProps;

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

const NAV_BUTTON = BUTTON_ICON;

/**
 * Pemilih rentang tanggal + jam (WIB) mode riwayat: preset di kiri, kalender
 * bulan untuk memilih tanggal awal lalu akhir, dan jam awal/akhir di bawahnya
 * (24 jam dalam bahasa Indonesia, AM/PM dalam bahasa Inggris). Rentang baru
 * diterapkan lewat "Terapkan".
 */
/** Draf dari nilai yang sedang tampil, beserta bulan yang dibuka di kalender. */
function initialDraft(props: DateRangePickerProps): { draft: Draft; view: CalendarDay } {
  if (!props.dateOnly) {
    return { draft: draftOf(props.fromMs, props.toMs), view: wibParts(props.toMs) };
  }
  const start = parseIsoDay(props.from ?? props.to ?? "");
  const end = parseIsoDay(props.to ?? props.from ?? "");
  return {
    draft: { start, end, startHour: 0, startMinute: 0, endHour: 0, endMinute: 0, preset: null },
    view: end ?? wibParts(props.nowMs),
  };
}

export default function DateRangePicker(props: DateRangePickerProps) {
  const { nowMs } = props;
  const { t, locale } = useI18n();
  const { isOpen, toggle, close, rootRef, triggerRef, panelRef } = useMenu({
    closeOnTab: false,
    focusFirst: false,
  });
  const weekStartsOn: 0 | 1 = locale === "id" ? 1 : 0;
  const titleId = useId();
  const errorId = useId();
  const [draft, setDraft] = useState<Draft>(() => initialDraft(props).draft);
  const [view, setView] = useState(() => {
    const { year, month } = initialDraft(props).view;
    return { year, month };
  });
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);
  // Mode tanggal: kolom (mulai/selesai) yang diisi klik kalender berikutnya.
  const [field, setField] = useState<RangeField>("start");

  // Dialog: fokus pindah ke preset terpilih (atau tombol pertama) saat dibuka.
  useEffect(() => {
    if (isOpen)
      panelRef.current?.querySelector<HTMLElement>("li [aria-pressed='true'],button")?.focus();
  }, [isOpen, panelRef]);

  // Saat dibuka, draf mulai dari rentang yang sedang tampil.
  const openOrClose = () => {
    if (!isOpen) {
      const initial = initialDraft(props);
      setDraft(initial.draft);
      setView({ year: initial.view.year, month: initial.view.month });
      setErrorKey(null);
      setField("start");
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
    if (props.dateOnly) {
      setField(field === "start" ? "end" : "start");
      setDraft((d) => {
        if (field === "start") {
          // Tanggal selesai dipertahankan selama masih sesudah tanggal mulai baru.
          const end = d.end && dayKey(d.end) >= dayKey(day) ? d.end : null;
          return { ...d, start: day, end, preset: null };
        }
        if (!d.start) return { ...d, start: day, end: day, preset: null };
        if (dayKey(day) < dayKey(d.start)) return { ...d, start: day, end: d.start, preset: null };
        return { ...d, end: day, preset: null };
      });
      return;
    }
    setDraft((d) => {
      // Klik pertama (atau sesudah rentang lengkap) = tanggal awal baru.
      if (!d.start || d.end) return { ...d, start: day, end: null, preset: null };
      if (dayKey(day) < dayKey(d.start)) return { ...d, start: day, end: d.start, preset: null };
      return { ...d, end: day, preset: null };
    });
  };

  const pickPreset = (key: PresetKey) => {
    const range = presetRange(key, nowMs, weekStartsOn, props.dateOnly === true);
    setDraft(draftOf(range.fromMs, range.toMs, key));
    const p = wibParts(range.toMs);
    setView({ year: p.year, month: p.month });
    setErrorKey(null);
  };

  const apply = () => {
    if (!draft.start) return setErrorKey("picker.errorIncomplete");
    const end = draft.end ?? draft.start;
    if (props.dateOnly) {
      props.onApply(isoDay(draft.start), isoDay(end));
      close(true);
      return;
    }
    const from = wibMs(draft.start.year, draft.start.month, draft.start.day, draft.startHour, draft.startMinute);
    const to = wibMs(end.year, end.month, end.day, draft.endHour, draft.endMinute);
    const result = checkRange(from, to, nowMs);
    if ("errorKey" in result) return setErrorKey(result.errorKey);
    props.onApply(result.fromMs, result.toMs);
    close(true);
  };

  const startKey = draft.start ? dayKey(draft.start) : null;
  const endKey = draft.end ? dayKey(draft.end) : startKey;

  const shownStart = props.dateOnly ? parseIsoDay(props.from ?? props.to ?? "") : null;
  const shownEnd = props.dateOnly ? parseIsoDay(props.to ?? props.from ?? "") : null;
  const buttonText = !props.dateOnly
    ? rangeButtonText(props.fromMs, props.toMs, locale)
    : shownStart && shownEnd
      ? dayRangeText(shownStart, shownEnd, locale)
      : `${t("picker.startDate")} – ${t("picker.endDate")}`;
  const buttonLabel = props.dateOnly
    ? `${t("picker.dateLabel")}: ${buttonText}`
    : `${t("picker.label")}: ${buttonText} WIB`;

  return (
    <div className="relative" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        onClick={openOrClose}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label={buttonLabel}
        className={`${BUTTON} v2-mono ${props.dateOnly ? "md:w-80 md:justify-start" : ""} max-sm:h-auto max-sm:min-h-10 max-sm:w-full max-sm:justify-start max-sm:whitespace-normal max-sm:py-2 max-sm:text-left`}
      >
        <Icon name="calendar" size={CONTROL_ICON} className="shrink-0" />
        <span>{buttonText}</span>
        {!props.dateOnly && <span className="text-[var(--mu)]">WIB</span>}
      </button>

      {isOpen && (
        <div
          ref={panelRef}
          role="dialog"
          aria-labelledby={titleId}
          // Mode tanggal dipakai di kiri halaman: mulai md panel dirata-kanankan
          // ke pemicu supaya tidak melewati tepi layar.
          className={`${panel} ${props.dateOnly ? "md:left-auto md:right-0" : ""} left-0 top-12 flex w-[600px] flex-col overflow-hidden max-sm:fixed max-sm:inset-x-2 max-sm:bottom-2 max-sm:top-auto max-sm:max-h-[calc(100dvh-16px)] max-sm:w-auto max-sm:overflow-y-auto`}
        >
          <h3 id={titleId} className="sr-only">
            {t(props.dateOnly ? "picker.dateLabel" : "picker.label")}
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
              {props.dateOnly && (
                <DayRangeFields start={draft.start} end={draft.end} active={field} onSelect={setField} />
              )}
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
            {props.dateOnly ? (
              <button
                type="button"
                onClick={() => {
                  props.onClear();
                  close(true);
                }}
                className={`${BUTTON} max-sm:w-full`}
              >
                {t("picker.clear")}
              </button>
            ) : (
              <div className="flex flex-col gap-2">
                <TimeSelectRow
                  label={t("picker.start")}
                  hour={draft.startHour}
                  minute={draft.startMinute}
                  onChange={(h, m) => setDraft((d) => ({ ...d, startHour: h, startMinute: m, preset: null }))}
                />
                <TimeSelectRow
                  label={t("picker.end")}
                  hour={draft.endHour}
                  minute={draft.endMinute}
                  onChange={(h, m) => setDraft((d) => ({ ...d, endHour: h, endMinute: m, preset: null }))}
                />
              </div>
            )}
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
