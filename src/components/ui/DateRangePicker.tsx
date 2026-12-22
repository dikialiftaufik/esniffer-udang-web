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
  hourLabel,
  isoDay,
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
import {
  calendarMonth,
  PICKER_SHEET,
  pickerTabs,
  sheetBackdrop,
  sheetHeader,
  shiftedMonth,
  type PickerTab,
} from "./calendarMonth";
import { BUTTON, BUTTON_PRIMARY, CONTROL_ICON } from "./controls";
import TimeColumns from "./TimeColumns";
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

/**
 * Pemilih rentang tanggal + jam (WIB) mode riwayat: preset di kiri, kalender
 * bulan untuk memilih tanggal awal lalu akhir, dan di kanannya kolom jam/menit
 * untuk waktu awal atau akhir (24 jam dalam bahasa Indonesia, AM/PM dalam
 * bahasa Inggris). Di bawah 768 px ketiganya bertumpuk. Rentang baru
 * diterapkan lewat "Simpan".
 */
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
  // Mode jam: waktu (mulai/selesai) yang sedang diatur di kolom jam/menit.
  const [edge, setEdge] = useState<RangeField>("start");
  // Ponsel: kalender dan jam bergantian.
  const [tab, setTab] = useState<PickerTab>("date");

  // Dialog: fokus pindah ke preset terpilih (atau tombol pertama) saat dibuka.
  useEffect(() => {
    if (isOpen)
      panelRef.current?.querySelector<HTMLElement>("li [aria-pressed='true'],button")?.focus();
  }, [isOpen, panelRef]);

  // Panel lebar digeser ke kiri bila dari posisi pemicu akan melewati tepi layar.
  useEffect(() => {
    const element = panelRef.current;
    // Lembar bawah di ponsel sudah selebar layar.
    if (!isOpen || !element || window.innerWidth < 768) return;
    element.style.marginLeft = "";
    const over = element.getBoundingClientRect().right - (document.documentElement.clientWidth - 16);
    if (over > 0) element.style.marginLeft = `${-over}px`;
  }, [isOpen, panelRef]);

  // Jam dan menit terpilih diletakkan di tengah kolomnya.
  useEffect(() => {
    if (!isOpen) return;
    panelRef.current?.querySelectorAll<HTMLElement>("[data-time-column]").forEach((column) => {
      const chosen = column.querySelector<HTMLElement>("[aria-checked='true']");
      if (chosen) column.scrollTop = chosen.offsetTop - (column.clientHeight - chosen.offsetHeight) / 2;
    });
  }, [isOpen, edge, tab, draft.preset, panelRef]);

  // Saat dibuka, draf mulai dari rentang yang sedang tampil.
  const openOrClose = () => {
    if (!isOpen) {
      const initial = initialDraft(props);
      setDraft(initial.draft);
      setView({ year: initial.view.year, month: initial.view.month });
      setErrorKey(null);
      setField("start");
      setEdge("start");
      setTab("date");
    }
    toggle();
  };

  const today = wibParts(nowMs);
  const todayKey = dayKey(today);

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

      {isOpen && sheetBackdrop(() => close(true))}
      {isOpen && (
        <div
          ref={panelRef}
          role="dialog"
          aria-labelledby={titleId}
          // Mode tanggal dipakai di kiri halaman: mulai md panel dirata-kanankan
          // ke pemicu supaya tidak melewati tepi layar.
          className={`${panel} ${props.dateOnly ? "md:left-auto md:right-0" : ""} left-0 top-12 flex w-auto flex-col overflow-hidden ${PICKER_SHEET}`}
        >
          {sheetHeader(titleId, t(props.dateOnly ? "picker.dateLabel" : "picker.label"), t("viewer.close"), () => close(true))}
          {/* Ponsel: preset menjadi deretan chip yang digeser ke samping di atas kalender. */}
          <div className="flex min-h-0 max-md:flex-col">
            <ul className="m-0 flex w-40 shrink-0 list-none flex-col gap-0.5 border-r border-[var(--bd)] p-2 max-md:w-auto max-md:flex-row max-md:gap-2 max-md:overflow-x-auto max-md:border-b max-md:border-r-0">
              {PRESETS.map((preset) => (
                <li key={preset.key} className="max-md:shrink-0">
                  <button
                    type="button"
                    aria-pressed={draft.preset === preset.key}
                    onClick={() => pickPreset(preset.key)}
                    className="flex h-10 w-full cursor-pointer items-center whitespace-nowrap rounded-lg px-3 text-left text-sm font-medium text-[var(--tx)] hover:bg-[var(--hov)] max-md:border max-md:border-[var(--bd)] aria-pressed:bg-[var(--navon)] aria-pressed:font-semibold aria-pressed:text-[var(--navontx)]"
                  >
                    {t(preset.labelKey)}
                  </button>
                </li>
              ))}
            </ul>

            <div className="flex flex-col gap-2 p-3 md:w-80">
              {!props.dateOnly && pickerTabs(tab, { date: t("picker.date"), time: t("picker.time") }, setTab)}
              <div className={`flex flex-col gap-2 ${props.dateOnly || tab === "date" ? "" : "max-md:hidden"}`}>
              {props.dateOnly && (
                <DayRangeFields start={draft.start} end={draft.end} active={field} onSelect={setField} />
              )}
              {calendarMonth({
                view,
                locale,
                todayKey,
                previousLabel: t("picker.previousMonth"),
                nextLabel: t("picker.nextMonth"),
                onShift: (delta) => setView(shiftedMonth(view, delta)),
                onPick: pickDay,
                isSelected: (cell) => sameDay(cell, draft.start) || sameDay(cell, draft.end),
                inRange: (cell) =>
                  startKey !== null && endKey !== null && dayKey(cell) > startKey && dayKey(cell) < endKey,
              })}
              </div>
            </div>

            {!props.dateOnly && (
              <div className={`flex flex-col gap-2 border-[var(--bd)] p-3 max-md:pt-0 md:w-56 md:border-l ${tab === "time" ? "" : "max-md:hidden"}`}>
                <div role="group" aria-label={t("picker.time")} className="grid grid-cols-2 gap-2">
                  {(["start", "end"] as const).map((side) => (
                    <button
                      key={side}
                      type="button"
                      aria-pressed={edge === side}
                      onClick={() => setEdge(side)}
                      className="flex h-12 min-w-0 cursor-pointer flex-col items-center justify-center rounded-lg border border-[var(--bd)] bg-[var(--nav)] text-[var(--tx)] hover:bg-[var(--hov)] aria-pressed:border-[var(--navontx)] aria-pressed:bg-[var(--navon)] aria-pressed:text-[var(--navontx)]"
                    >
                      <span className="text-xs font-semibold leading-4">
                        {t(side === "start" ? "picker.start" : "picker.end")}
                      </span>
                      <span className="v2-mono whitespace-nowrap text-sm font-bold leading-5">
                        {side === "start"
                          ? `${hourLabel(draft.startHour, locale)}:${String(draft.startMinute).padStart(2, "0")}`
                          : `${hourLabel(draft.endHour, locale)}:${String(draft.endMinute).padStart(2, "0")}`}
                      </span>
                    </button>
                  ))}
                </div>
                <div className="flex grow flex-col items-stretch md:items-center [&>div]:md:grow">
                  <TimeColumns
                    hour={edge === "start" ? draft.startHour : draft.endHour}
                    minute={edge === "start" ? draft.startMinute : draft.endMinute}
                    onChange={(hour, minute) =>
                      setDraft((d) => ({
                        ...d,
                        ...(edge === "start"
                          ? { startHour: hour, startMinute: minute }
                          : { endHour: hour, endMinute: minute }),
                        preset: null,
                      }))
                    }
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--bd)] px-4 py-3">
            {props.dateOnly && (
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
            )}
            <div className="grid w-full grid-cols-2 gap-2 sm:ml-auto sm:flex sm:w-auto sm:items-center">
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
