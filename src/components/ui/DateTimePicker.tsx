"use client";

import { useEffect, useId, useState } from "react";
import {
  dateTimeInputValue,
  dateTimeText,
  dayKey,
  parseDateTimeInput,
  sameDay,
  wibMs,
  wibParts,
  type WibParts,
} from "../../client/date-range";
import { useI18n } from "../../client/i18n/I18nProvider";
import { Icon } from "../shell/dashboard/icons";
import { panel } from "../shell/dashboard/styles";
import { useMenu } from "../shell/dashboard/useMenu";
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

export interface DateTimePickerProps {
  id: string;
  /** `YYYY-MM-DDTHH:mm` waktu WIB; kosong = belum dipilih. */
  value: string;
  onChange: (value: string) => void;
  /** Id label kolom; dibacakan bersama nilai yang terpilih. */
  labelledBy: string;
  describedBy?: string;
  invalid?: boolean;
}

/** Lebar panel mulai md (kalender + dua kolom jam). */
const PANEL_WIDTH = 480;

/**
 * Pemilih satu tanggal + jam (WIB) untuk kolom isian: kalender yang sama
 * dengan pemilih rentang dashboard, kolom jam dan menit di sampingnya (di
 * ponsel: di bawahnya). Nilai baru dipakai lewat
 * "Simpan"; tanggal sesudah hari ini tidak bisa dipilih.
 */
export default function DateTimePicker({ id, value, onChange, labelledBy, describedBy, invalid }: DateTimePickerProps) {
  const { t, locale } = useI18n();
  const { isOpen, toggle, close, rootRef, triggerRef, panelRef } = useMenu({ closeOnTab: false, focusFirst: false });
  const titleId = useId();
  const [draft, setDraft] = useState<WibParts | null>(null);
  const [view, setView] = useState({ year: 2000, month: 0 });
  // Jam dibaca saat panel dibuka supaya render tetap murni.
  const [nowMs, setNowMs] = useState(0);
  // Panel dirata-kanankan bila dari kiri pemicu akan melewati tepi layar.
  const [alignRight, setAlignRight] = useState(false);
  const [tab, setTab] = useState<PickerTab>("date");

  useEffect(() => {
    if (!isOpen) return;
    panelRef.current?.querySelector<HTMLElement>("[aria-pressed='true'],[aria-current='date']")?.focus();
    // Panel tinggi: pastikan jam dan tombol aksinya ikut terlihat.
    panelRef.current?.scrollIntoView({ block: "nearest" });
  }, [isOpen, panelRef]);

  useEffect(() => {
    if (!isOpen) return;
    // Jam dan menit terpilih diletakkan di tengah kolomnya.
    panelRef.current?.querySelectorAll<HTMLElement>("[data-time-column]").forEach((column) => {
      const chosen = column.querySelector<HTMLElement>("[aria-checked='true']");
      if (chosen) column.scrollTop = chosen.offsetTop - (column.clientHeight - chosen.offsetHeight) / 2;
    });
  }, [isOpen, tab, panelRef]);

  const openOrClose = () => {
    if (!isOpen) {
      const now = Date.now();
      const start = parseDateTimeInput(value) ?? wibParts(now);
      setNowMs(now);
      const left = triggerRef.current?.getBoundingClientRect().left ?? 0;
      setAlignRight(left + PANEL_WIDTH > window.innerWidth);
      setDraft(start);
      setView({ year: start.year, month: start.month });
      setTab("date");
    }
    toggle();
  };

  const apply = (parts: WibParts) => {
    onChange(dateTimeInputValue(parts));
    close(true);
  };

  const shown = parseDateTimeInput(value);
  const text = shown
    ? `${dateTimeText(wibMs(shown.year, shown.month, shown.day, shown.hour, shown.minute), locale)} WIB`
    : t("picker.choose");

  return (
    <div className="relative" ref={rootRef}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        onClick={openOrClose}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-labelledby={`${labelledBy} ${id}`}
        aria-describedby={describedBy}
        data-invalid={invalid || undefined}
        className="box-border flex h-10 w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-lg border border-[var(--ctl)] bg-[var(--inp)] px-3 text-left text-sm leading-5 text-[var(--tx)] data-invalid:border-[var(--danger)]"
      >
        <span className={`truncate ${shown ? "" : "text-[var(--mu)]"}`}>{text}</span>
        <Icon name="calendar" size={CONTROL_ICON} className="shrink-0 text-[var(--mu)]" />
      </button>

      {isOpen && draft && sheetBackdrop(() => close(true))}
      {isOpen && draft && (
        <div
          ref={panelRef}
          role="dialog"
          aria-labelledby={titleId}
          className={`${panel} top-12 flex w-80 flex-col gap-3 p-3 md:w-auto ${alignRight ? "right-0" : "left-0"} ${PICKER_SHEET}`}
        >
          <div className="-m-3 mb-0 md:m-0">
            {sheetHeader(titleId, t("picker.dateTimeLabel"), t("viewer.close"), () => close(true))}
          </div>
          {pickerTabs(tab, { date: t("picker.date"), time: t("picker.time") }, setTab)}
          <div className="flex flex-col gap-3 md:flex-row">
            <div className={`flex flex-col gap-2 md:w-72 ${tab === "date" ? "" : "max-md:hidden"}`}>
              {calendarMonth({
                view,
                locale,
                todayKey: dayKey(wibParts(nowMs)),
                previousLabel: t("picker.previousMonth"),
                nextLabel: t("picker.nextMonth"),
                onShift: (delta) => setView(shiftedMonth(view, delta)),
                onPick: (day) => setDraft({ ...draft, year: day.year, month: day.month, day: day.day }),
                isSelected: (day) => sameDay(day, draft),
              })}
            </div>
            <div className={`flex flex-col md:border-l md:border-[var(--bd)] md:pl-3 [&>div]:md:grow ${tab === "time" ? "" : "max-md:hidden"}`}>
              <TimeColumns
                hour={draft.hour}
                minute={draft.minute}
                onChange={(hour, minute) => setDraft({ ...draft, hour, minute })}
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 border-t border-[var(--bd)] pt-3 md:flex md:justify-end">
            <button type="button" onClick={() => apply(wibParts(Date.now()))} className={`${BUTTON} md:mr-auto`}>
              <Icon name="clock" size={CONTROL_ICON} />
              {t("picker.now")}
            </button>
            <button type="button" onClick={() => close(true)} className={BUTTON}>
              {t("picker.cancel")}
            </button>
            <button type="button" onClick={() => apply(draft)} className={BUTTON_PRIMARY}>
              {t("picker.apply")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
