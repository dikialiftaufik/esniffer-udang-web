"use client";

import { useI18n } from "../../../../client/i18n/I18nProvider";
import { formatClock, formatDay } from "../../../../client/i18n/format";
import { Icon, type IconName } from "../../../../components/shell/dashboard/icons";
import type { ChipTone } from "../../client/panel-view";
import type { RangeKey } from "../../client/ranges";
import type { DashboardMode, DashboardView } from "../../hooks/useDashboardState";
import RangeSelect from "./RangeSelect";

export interface PanelHeaderProps {
  /** `{sensor} · {gas}`. */
  title: string;
  /** Baris 1: rentang + tanggal awal–akhir WIB. */
  windowLine: string;
  /** Baris 2: live/riwayat/offline. */
  note: string;
  /** Jam server (epoch ms). */
  nowMs: number;
  chip: { tone: ChipTone; text: string };
  mode: DashboardMode;
  view: DashboardView;
  range: RangeKey;
  rangeButtonLabel: string;
  onMode: (mode: DashboardMode) => void;
  onView: (view: DashboardView) => void;
  onRange: (range: RangeKey) => void;
}

const CHIP = "box-border inline-flex min-h-11 items-center gap-2 rounded-xl border px-3.5 text-sm";
const CHIP_TONE: Record<ChipTone, string> = {
  on: "border-[var(--onbd)] bg-[var(--onbg)] text-[var(--ontx)]",
  off: "border-[var(--offbd)] bg-[var(--offbg)] text-[var(--offtx)]",
  neutral: "border-[var(--bd)] bg-[var(--st)] text-[var(--tx)]",
};
const DOT: Record<ChipTone, string> = {
  on: "bg-[var(--onbd)]",
  off: "bg-[var(--offbd)]",
  neutral: "bg-[var(--mu)]",
};
const SEGMENT_BUTTON =
  "inline-flex min-h-11 cursor-pointer items-center gap-2 px-3.5 text-sm font-semibold text-[var(--tx)] hover:bg-[var(--hov)] aria-pressed:bg-[var(--navon)] aria-pressed:text-[var(--navontx)]";

function Segment<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; text: string; icon: IconName | "live" }[];
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex overflow-hidden rounded-xl border border-[var(--bd)] bg-[var(--nav)]"
    >
      {options.map((option, index) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => option.value !== value && onChange(option.value)}
          className={`${SEGMENT_BUTTON} ${index > 0 ? "border-l border-[var(--bd)]" : ""}`}
        >
          {option.icon === "live" ? (
            <span
              aria-hidden="true"
              className={`h-2.5 w-2.5 rounded-full ${
                option.value === value ? "bg-[var(--offbd)] motion-safe:animate-pulse" : "bg-[var(--mu)]"
              }`}
            />
          ) : (
            <Icon name={option.icon} size={18} />
          )}
          {option.text}
        </button>
      ))}
    </div>
  );
}

/** Judul panel, baris jendela/mode, jam server, chip koneksi, dan kontrol tampilan. */
export default function PanelHeader(props: PanelHeaderProps) {
  const { t, locale } = useI18n();
  const { chip } = props;
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <h2 className="m-0 text-[22px] font-bold text-[var(--tx)]">{props.title}</h2>
        <p className="mt-1 text-sm text-[var(--mu)]">{props.windowLine}</p>
        <p className="mt-0.5 text-sm text-[var(--mu)]">{props.note}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <div className={`${CHIP} ${CHIP_TONE.neutral}`}>
          <Icon name="clock" size={18} />
          <span className="sr-only">{t("panel.clock")}:</span>
          <b className="v2-mono text-sm font-bold">{t("panel.clockTime", { time: formatClock(props.nowMs) })}</b>
          <span className="text-[13px] text-[var(--mu)]">{formatDay(locale, props.nowMs)}</span>
        </div>
        <span role="status" data-connection-chip={chip.tone} className={`${CHIP} ${CHIP_TONE[chip.tone]}`}>
          <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${DOT[chip.tone]}`} />
          <span className="sr-only">{t("panel.connectionStatus")}:</span>
          {chip.text}
        </span>
        <Segment
          label={t("panel.modeLabel")}
          value={props.mode}
          onChange={props.onMode}
          options={[
            { value: "live", text: t("panel.modeLive"), icon: "live" },
            { value: "history", text: t("panel.modeHistory"), icon: "clock" },
          ]}
        />
        <Segment
          label={t("panel.viewLabel")}
          value={props.view}
          onChange={props.onView}
          options={[
            { value: "chart", text: t("panel.viewChart"), icon: "chart" },
            { value: "table", text: t("panel.viewTable"), icon: "table" },
          ]}
        />
        <RangeSelect value={props.range} label={props.rangeButtonLabel} onChange={props.onRange} />
      </div>
    </div>
  );
}
