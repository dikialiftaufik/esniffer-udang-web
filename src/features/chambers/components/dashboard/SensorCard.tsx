"use client";

import Image from "next/image";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { formatDateTime, formatNumber } from "../../../../client/i18n/format";
import { Icon } from "../../../../components/shell/dashboard/icons";
import {
  badgeView,
  changeView,
  gaugeZones,
  type BadgeTone,
  type SensorCardMeta,
  type SensorCardView,
} from "../../client/sensor-cards";

export interface SensorCardProps {
  meta: SensorCardMeta;
  view: SensorCardView;
  /** Label rentang pendek untuk baris perubahan, mis. "15 mnt". */
  rangeLabel: string;
  selected: boolean;
  onSelect: () => void;
  /**
   * Nilai valid terakhir dari /latest (≤ 24 jam) untuk jendela live yang tidak
   * punya nilai valid; tampil redup bersama waktunya. Null = tidak ada.
   */
  lastValid: { value: number; at: string } | null;
}

const TONE: Record<BadgeTone, string> = {
  fresh: "bg-[var(--fresh-bg)] text-[var(--fresh-tx)]",
  edible: "bg-[var(--edible-bg)] text-[var(--edible-tx)]",
  spoiled: "bg-[var(--spoiled-bg)] text-[var(--spoiled-tx)]",
  error: "bg-[var(--dangerbg)] text-[var(--danger)]",
  neutral: "border border-[var(--bd)] bg-[var(--nav)] text-[var(--lab)]",
};

/** Satu kartu sensor: nilai pada jendela terpilih, perubahan, badge, dan tombol pilih grafik. */
export default function SensorCard({
  meta,
  view,
  rangeLabel,
  selected,
  onSelect,
  lastValid,
}: SensorCardProps) {
  const { t, locale } = useI18n();
  const name = typeof meta.name === "string" ? meta.name : t(meta.name.key);
  const badge = view.badge === "none" ? null : badgeView(view.badge);
  const change = changeView(view.change, meta.decimals);
  const zones = gaugeZones();
  // Rentang tanpa nilai valid: pakai nilai valid terakhir (redup + waktunya).
  const fallback = view.value === null ? lastValid : null;
  const value = fallback ? fallback.value : view.value;
  const dimmed = view.isLastValid || fallback !== null;
  const lastValidAt = fallback ? fallback.at : view.isLastValid ? view.lastValidAt : null;

  const changeText = change
    ? t("card.changeOver", {
        change: `${change.sign}${formatNumber(locale, change.magnitude, meta.decimals)} ${meta.unit}`,
        range: rangeLabel,
      })
    : "—";
  const pickLabel = selected ? t("card.onChart") : t("card.showChart");

  return (
    <li
      className={`${meta.colorClass} @container relative flex min-w-0 cursor-pointer flex-col rounded-2xl border border-t-4 bg-[var(--t)] p-4 text-[var(--tx)] ${
        selected
          ? "border-[color:var(--c)] shadow-[0_0_0_2px_var(--c)]"
          : "border-[var(--bd)] hover:border-[color:var(--c)]"
      } border-t-[color:var(--c)]`}
    >
      <div className="flex items-center gap-3">
        {/* Kartu sempit (< 240 px, 2 kolom di ponsel): gambar dekoratif disembunyikan
            agar nama gas terbaca utuh, bukan terpotong "…". */}
        <span className="hidden h-10 w-10 flex-none overflow-hidden rounded-lg border border-[var(--bd)] bg-[var(--nav)] @min-[240px]:block">
          <Image
            src={meta.image}
            alt=""
            width={40}
            height={40}
            className="block h-full w-full object-cover"
          />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-base font-bold leading-6">{name}</span>
          <span className="text-xs leading-4 text-[var(--mu)] @min-[240px]:truncate">{t(meta.subtitleKey)}</span>
        </span>
      </div>

      {/* Kelompok nilai (angka, waktu valid terakhir, perubahan): jarak dalam 4 px,
          dipisah 16 px dari identitas sensor dan tombol (hukum kedekatan). */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <span className={`flex items-baseline gap-1 whitespace-nowrap ${dimmed ? "opacity-60" : ""}`}>
          <b className="text-[28px] font-bold leading-8 tracking-[-0.02em]">
            {formatNumber(locale, value, meta.decimals)}
          </b>
          <i className="text-sm font-semibold not-italic leading-5 text-[var(--tx2)]">{meta.unit}</i>
        </span>
        {badge && (
          <span
            data-badge=""
            className={`inline-flex min-h-6 items-center gap-1 whitespace-nowrap rounded-full pl-2 pr-2 text-xs font-bold leading-4 ${TONE[badge.tone]}`}
          >
            <Icon name={badge.icon} size={14} />
            <span>{t(badge.labelKey)}</span>
          </span>
        )}
      </div>

      {lastValidAt && (
        <p className="m-0 mt-1 text-xs leading-4 text-[var(--mu)]">
          {t("card.lastValid", { time: formatDateTime(locale, Date.parse(lastValidAt)) })}
        </p>
      )}

      <p
        className={`m-0 mt-1 inline-flex items-center gap-1 text-xs font-semibold leading-4 text-[var(--tx2)] ${
          dimmed ? "opacity-60" : ""
        }`}
      >
        {change && (
          <Icon
            name={change.direction === "up" ? "arrowUp" : change.direction === "down" ? "arrowDown" : "dash"}
            size={14}
          />
        )}
        <span>{changeText}</span>
      </p>

      {view.gaugePercent !== null && (
        <div aria-hidden="true" className="relative mt-3 flex h-2 w-full gap-0.5">
          <i
            className="block h-full rounded-l bg-[var(--zone-fresh)]"
            style={{ width: `${zones.fresh}%` }}
          />
          <i className="block h-full bg-[var(--zone-edible)]" style={{ width: `${zones.edible}%` }} />
          <i
            className="block h-full rounded-r bg-[var(--zone-spoiled)]"
            style={{ width: `${zones.spoiled}%` }}
          />
          <u
            className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--t)] bg-[var(--tx)] shadow-[0_0_0_1px_var(--tx)]"
            style={{ left: `${view.gaugePercent}%` }}
          />
        </div>
      )}

      {/* Seluruh kartu bisa diklik (area sentuh = kartu): ::after tombol menutupi kartu. */}
      <div className="mt-auto pt-4">
        <button
          type="button"
          onClick={onSelect}
          aria-pressed={selected}
          aria-label={`${pickLabel} · ${name}`}
          className={`flex h-8 w-full cursor-pointer items-center gap-2 rounded-lg border border-[color:var(--c)] px-3 text-left text-sm font-semibold after:absolute after:inset-0 after:rounded-2xl after:content-[''] ${
            selected ? "bg-[var(--c)] text-[var(--ic)]" : "bg-transparent text-[var(--tx2)]"
          }`}
        >
          <Icon name="chart" size={16} />
          <span>{pickLabel}</span>
        </button>
      </div>
    </li>
  );
}
