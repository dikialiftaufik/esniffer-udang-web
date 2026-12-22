import { dayKey, monthGrid, type CalendarDay } from "../../client/date-range";
import { Icon } from "../shell/dashboard/icons";
import { BUTTON_ICON, CONTROL_ICON, SEGMENT_BUTTON, SEGMENT_GROUP } from "./controls";

export interface CalendarMonthOptions {
  view: { year: number; month: number };
  locale: "id" | "en";
  todayKey: number;
  previousLabel: string;
  nextLabel: string;
  onShift: (delta: number) => void;
  onPick: (day: CalendarDay) => void;
  isSelected: (day: CalendarDay) => boolean;
  inRange?: (day: CalendarDay) => boolean;
}

/** Bulan baru sesudah digeser `delta` bulan. */
export function shiftedMonth(view: { year: number; month: number }, delta: number) {
  const m = view.month + delta;
  return { year: view.year + Math.floor(m / 12), month: ((m % 12) + 12) % 12 };
}

/**
 * Kepala bulan + grid tanggal yang dipakai pemilih rentang dan pemilih tanggal
 * tunggal. Hari sesudah hari ini tidak bisa dipilih. Fungsi biasa (tanpa hook),
 * bukan komponen, sehingga isinya menjadi bagian pohon pemanggil.
 */
export function calendarMonth({
  view,
  locale,
  todayKey,
  previousLabel,
  nextLabel,
  onShift,
  onPick,
  isSelected,
  inRange,
}: CalendarMonthOptions) {
  const tag = locale === "id" ? "id-ID" : "en-US";
  const weekStartsOn: 0 | 1 = locale === "id" ? 1 : 0;
  const monthName = new Intl.DateTimeFormat(tag, { month: "long", year: "numeric", timeZone: "UTC" }).format(
    Date.UTC(view.year, view.month, 1),
  );
  const weekday = new Intl.DateTimeFormat(tag, { weekday: "short", timeZone: "UTC" });
  // 4 Jan 1970 adalah Minggu.
  const weekdayNames = Array.from({ length: 7 }, (_, i) =>
    weekday.format(Date.UTC(1970, 0, 4 + ((i + weekStartsOn) % 7))),
  );
  const fullDate = new Intl.DateTimeFormat(tag, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const canGoForward = view.year * 12 + view.month < Math.floor(todayKey / 10_000) * 12 + Math.floor(todayKey / 100) % 100;

  return (
    <>
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => onShift(-1)} aria-label={previousLabel} className={BUTTON_ICON}>
          <Icon name="chevronLeft" size={CONTROL_ICON} />
        </button>
        <span aria-live="polite" className="text-base font-bold capitalize text-[var(--tx)]">
          {monthName}
        </span>
        <button
          type="button"
          onClick={() => onShift(1)}
          disabled={!canGoForward}
          aria-label={nextLabel}
          className={BUTTON_ICON}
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
          const selected = isSelected(cell);
          const between = inRange?.(cell) ?? false;
          return (
            <button
              key={key}
              type="button"
              disabled={key > todayKey}
              aria-pressed={selected || between}
              aria-current={key === todayKey ? "date" : undefined}
              aria-label={fullDate.format(Date.UTC(cell.year, cell.month, cell.day))}
              onClick={() => onPick(cell)}
              className={`h-10 cursor-pointer text-sm font-medium disabled:cursor-not-allowed disabled:opacity-35 ${
                selected
                  ? "rounded-lg bg-[var(--navontx)] font-bold text-[var(--nav)]"
                  : between
                    ? "bg-[var(--navon)] text-[var(--navontx)]"
                    : `rounded-lg hover:bg-[var(--hov)] ${cell.inMonth ? "text-[var(--tx)]" : "text-[var(--mu)]"}`
              } ${key === todayKey && !selected ? "underline decoration-2 underline-offset-4" : ""}`}
            >
              {cell.day}
            </button>
          );
        })}
      </div>
    </>
  );
}

/**
 * Di bawah 768 px panel pemilih menjadi lembar bawah: selebar layar, paling
 * tinggi 85% layar, di atas latar gelap.
 */
export const PICKER_SHEET =
  "max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:top-auto max-md:max-h-[85dvh] max-md:w-full max-md:max-w-none max-md:overflow-y-auto max-md:rounded-b-none";

/** Latar gelap lembar bawah; diketuk untuk menutup. */
export function sheetBackdrop(onClose: () => void) {
  return <div aria-hidden="true" onClick={onClose} className="fixed inset-0 z-40 bg-black/50 md:hidden" />;
}

/** Judul dan tombol tutup lembar bawah; mulai md judul hanya untuk pembaca layar. */
export function sheetHeader(titleId: string, title: string, closeLabel: string, onClose: () => void) {
  return (
    <div className="flex items-center justify-between gap-2 max-md:px-3 max-md:pt-3 md:sr-only">
      <h3 id={titleId} className="m-0 text-base font-bold leading-6 text-[var(--tx)]">
        {title}
      </h3>
      <button type="button" onClick={onClose} aria-label={closeLabel} title={closeLabel} className={`${BUTTON_ICON} md:hidden`}>
        <Icon name="close" size={CONTROL_ICON} />
      </button>
    </div>
  );
}

export type PickerTab = "date" | "time";

/** Saklar Tanggal/Jam di ponsel, supaya kalender dan jam tidak bertumpuk. */
export function pickerTabs(
  active: PickerTab,
  labels: Record<PickerTab, string>,
  onSelect: (tab: PickerTab) => void,
) {
  return (
    <div className="md:hidden">
      <div className={`${SEGMENT_GROUP} w-full`}>
        {(["date", "time"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            aria-pressed={active === tab}
            onClick={() => onSelect(tab)}
            className={`${SEGMENT_BUTTON} min-w-0 flex-1 justify-center`}
          >
            <Icon name={tab === "date" ? "calendar" : "clock"} size={CONTROL_ICON} />
            {labels[tab]}
          </button>
        ))}
      </div>
    </div>
  );
}
