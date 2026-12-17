"use client";

import { useI18n } from "../../../../client/i18n/I18nProvider";
import { formatClock, formatDate } from "../../../../client/i18n/format";
import { Icon, type IconName } from "../../../../components/shell/dashboard/icons";
import type { ChipTone } from "../../client/panel-view";
import type { RangeKey } from "../../client/ranges";
import type { DashboardMode, DashboardView } from "../../hooks/useDashboardState";
import { CHIP, CONTROL_ICON, SEGMENT_BUTTON, SEGMENT_GROUP } from "../../../../components/ui/controls";
import RangeSelect from "./RangeSelect";

export interface PanelHeaderProps {
  /** `{sensor} · {gas}`. */
  title: string;
  /** Rentang waktu data mode Terkini (hari, tanggal, jam WIB); null = tidak ditampilkan. */
  span: string | null;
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
      className={`${SEGMENT_GROUP} w-full @min-[640px]:w-auto`}
    >
      {options.map((option, index) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => option.value !== value && onChange(option.value)}
          className={`${SEGMENT_BUTTON} flex-1 justify-center @min-[640px]:flex-none ${index > 0 ? "border-l border-[var(--bd)]" : ""}`}
        >
          {option.icon === "live" ? (
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${
                option.value === value ? "bg-[var(--onbd)] motion-safe:animate-pulse" : "bg-[var(--mu)]"
              }`}
            />
          ) : (
            // Panel sempit: ikon disembunyikan agar teks tidak terpotong.
            <Icon name={option.icon} size={CONTROL_ICON} className="hidden @min-[480px]:block" />
          )}
          {option.text}
        </button>
      ))}
    </div>
  );
}

/**
 * Kepala panel, mobile-first. Tata letaknya ditentukan lebar panel (container
 * query), bukan panjang judul, jadi semua sensor tampil sama:
 * - < 640 px: judul (boleh dua baris), chip status, lalu kontrol dalam grid dua
 *   kolom selebar panel (Live/Riwayat | Grafik/Tabel, rentang selebar penuh).
 * - 640–1359 px: judul di atas, status dan kontrol berderet di bawahnya.
 * - ≥ 1360 px: satu baris, judul kiri (dipotong "…" bila perlu), kontrol kanan.
 */
export default function PanelHeader(props: PanelHeaderProps) {
  const { t, locale } = useI18n();
  const { chip } = props;
  return (
    <div className="@container">
      <div className="flex flex-col gap-4 @min-[1360px]:flex-row @min-[1360px]:items-center @min-[1360px]:justify-between">
        {/* Judul lalu rentang data sebagai metadata: lebih kecil, bobot normal,
            warna redup, jadi terbaca sebagai keterangan judul, bukan judul kedua. */}
        <div className="flex min-w-0 flex-col gap-1">
          <h2
            title={props.title}
            className="m-0 min-w-0 text-xl font-bold leading-7 text-[var(--tx)] @min-[1360px]:truncate"
          >
            {props.title}
          </h2>
          {props.span && (
            <p className="m-0 flex min-w-0 items-start gap-2 text-sm font-normal leading-5 text-[var(--mu)]">
              <span aria-hidden="true" className="flex h-5 shrink-0 items-center">
                <Icon name="calendar" size={CONTROL_ICON} />
              </span>
              <span className="sr-only">{t("panel.spanLabel")}:</span>
              <span className="min-w-0">{props.span}</span>
            </p>
          )}
        </div>
        {/* Dua kelompok: status (jam, koneksi) dan kontrol tampilan; jarak dalam
            kelompok 8 px, antarkelompok 24 px (hukum kedekatan). */}
        <div className="flex flex-col gap-2 @min-[640px]:flex-row @min-[640px]:flex-wrap @min-[640px]:items-center @min-[640px]:gap-x-6 @min-[1360px]:flex-nowrap">
          <div className="flex flex-wrap items-center gap-2">
            <div className={`${CHIP} ${CHIP_TONE.neutral}`}>
              <Icon name="clock" size={CONTROL_ICON} />
              <span className="sr-only">{t("panel.clock")}:</span>
              <b className="v2-mono font-bold">{t("panel.clockTime", { time: formatClock(props.nowMs) })}</b>
              <span className="text-[var(--mu)]">{formatDate(locale, props.nowMs)}</span>
            </div>
            <span role="status" data-connection-chip={chip.tone} className={`${CHIP} ${CHIP_TONE[chip.tone]}`}>
              <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${DOT[chip.tone]}`} />
              <span className="sr-only">{t("panel.connectionStatus")}:</span>
              {chip.text}
            </span>
          </div>
          {/* Di bawah 480 px tiap segmen selebar panel (dua segmen berdampingan
              tidak muat: "Riwayat" terpotong). */}
          <div className="grid grid-cols-1 gap-2 @min-[480px]:grid-cols-2 @min-[640px]:flex @min-[640px]:items-center">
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
            <div className="@min-[480px]:col-span-2 @min-[640px]:col-span-1">
              <RangeSelect value={props.range} label={props.rangeButtonLabel} onChange={props.onRange} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
