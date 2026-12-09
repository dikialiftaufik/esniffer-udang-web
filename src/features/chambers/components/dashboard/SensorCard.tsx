"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { formatDateTime, formatNumber } from "../../../../client/i18n/format";
import { useMenu } from "../../../../components/shell/dashboard/useMenu";
import { Icon } from "../../../../components/shell/dashboard/icons";
import type { StorageKind } from "../../../../shared/dataset/freshness-reference.ts";
import {
  badgeView,
  changeView,
  freshnessOf,
  gaugeZones,
  popoverAlign,
  referenceSections,
  type BadgeTone,
  type SensorCardMeta,
  type SensorCardView,
} from "../../client/sensor-cards";
import SensorInfoPopover from "./SensorInfoPopover";

export interface SensorCardProps {
  meta: SensorCardMeta;
  view: SensorCardView;
  /** Label rentang pendek untuk baris perubahan, mis. "15 mnt". */
  rangeLabel: string;
  /** Akhir jendela (epoch ms) bila bukan live; tampil sebagai "Pada … WIB". */
  atMs: number | null;
  selected: boolean;
  onSelect: () => void;
  /** Median MQ-137 30 dtk (dasar status); dipakai popover MQ-137. */
  median30s: number | null;
  /** Kondisi simpan sesi aktif; null = tanpa sesi. */
  activeStorage: StorageKind | null;
}

const TONE: Record<BadgeTone, string> = {
  fresh: "bg-[var(--fresh-bg)] text-[var(--fresh-tx)]",
  edible: "bg-[var(--edible-bg)] text-[var(--edible-tx)]",
  spoiled: "bg-[var(--spoiled-bg)] text-[var(--spoiled-tx)]",
  error: "bg-[var(--dangerbg)] text-[var(--danger)]",
  neutral: "border border-[var(--bd)] bg-[var(--nav)] text-[var(--lab)]",
};
const POPOVER_WIDTH = 300;

/** Satu kartu sensor: nilai pada jendela terpilih, perubahan, badge, dan tombol pilih grafik. */
export default function SensorCard({
  meta,
  view,
  rangeLabel,
  atMs,
  selected,
  onSelect,
  median30s,
  activeStorage,
}: SensorCardProps) {
  const { t, locale } = useI18n();
  const { isOpen, toggle, close, rootRef, triggerRef, panelRef } = useMenu({
    closeOnTab: false,
    focusFirst: false,
  });
  const cardRef = useRef<HTMLLIElement>(null);
  const [align, setAlign] = useState<"left" | "right">("left");

  // Popover dialog: fokus pindah ke tombol tutupnya; Esc mengembalikan fokus ke pemicu.
  useEffect(() => {
    if (isOpen) panelRef.current?.querySelector<HTMLElement>("button")?.focus();
  }, [isOpen, panelRef]);

  const toggleInfo = () => {
    if (!isOpen && cardRef.current) {
      const rect = cardRef.current.getBoundingClientRect();
      const width = Math.min(POPOVER_WIDTH, window.innerWidth - 32);
      setAlign(popoverAlign(rect, window.innerWidth, width));
    }
    toggle();
  };

  const name = typeof meta.name === "string" ? meta.name : t(meta.name.key);
  const badge = badgeView(view.badge);
  const change = changeView(view.change, meta.decimals);
  const zones = gaugeZones();
  // Status dan dasarnya (median) hanya ada untuk MQ-137 yang sedang berstatus.
  const currentStatus = meta.key === "mq137" ? freshnessOf(view.badge) : null;
  const basis = currentStatus ? median30s : null;

  const changeText = change
    ? t("card.changeOver", {
        change: `${change.sign}${formatNumber(locale, change.magnitude, meta.decimals)} ${meta.unit}`,
        range: rangeLabel,
      })
    : "—";
  const pickLabel = selected ? t("card.onChart") : t("card.showChart");

  return (
    <li
      ref={cardRef}
      className={`${meta.colorClass} relative flex min-w-0 cursor-pointer flex-col rounded-2xl border border-t-4 bg-[var(--t)] p-4 text-[var(--tx)] min-[1280px]:max-[1699px]:px-3 ${
        selected
          ? "border-[color:var(--c)] shadow-[0_0_0_2px_var(--c)]"
          : "border-[var(--bd)] hover:border-[color:var(--c)]"
      } border-t-[color:var(--c)]`}
    >
      <div className="flex items-center gap-3 max-[760px]:flex-col max-[760px]:items-start">
        <span className="h-[76px] w-[76px] flex-none overflow-hidden rounded-[14px] border border-[var(--bd)] bg-[var(--nav)]">
          <Image
            src={meta.image}
            alt=""
            width={76}
            height={76}
            className="block h-full w-full object-cover"
          />
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-lg font-bold leading-tight">{name}</span>
          <span className="text-[13px] leading-snug text-[var(--mu)]">{t(meta.subtitleKey)}</span>
        </span>
      </div>

      {/* Nilai dan badge satu baris (desain 1440/1920). Pada 5 kolom yang sempit
          (1280–1699 px) ukuran dirapatkan; lebih sempit lagi badge turun ke baris berikutnya. */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 min-[1280px]:max-[1699px]:gap-x-1">
        <span className={`flex items-baseline gap-1 whitespace-nowrap ${view.isLastValid ? "opacity-60" : ""}`}>
          <b className="text-[32px] font-bold leading-[1.1] tracking-[-0.02em] max-[760px]:text-[28px] min-[1280px]:max-[1699px]:text-[26px]">
            {formatNumber(locale, view.value, meta.decimals)}
          </b>
          <i className="text-[15px] font-semibold not-italic text-[var(--tx2)] min-[1280px]:max-[1699px]:text-[13px]">
            {meta.unit}
          </i>
        </span>
        <div className="flex items-center gap-0.5">
          <span
            data-badge=""
            className={`inline-flex min-h-7 items-center gap-1.5 whitespace-nowrap rounded-full pl-[7px] pr-2.5 text-xs font-bold leading-none min-[1280px]:max-[1699px]:gap-1 min-[1280px]:max-[1699px]:pl-1.5 min-[1280px]:max-[1699px]:pr-2 min-[1280px]:max-[1699px]:text-[11px] ${TONE[badge.tone]}`}
          >
            <Icon name={badge.icon} size={15} />
            <span>{t(badge.labelKey)}</span>
          </span>
          <div ref={rootRef} className="z-[2] -my-2 -mr-[11px] -ml-0.5 min-[1280px]:max-[1699px]:-ml-2.5">
            <button
              ref={triggerRef}
              type="button"
              onClick={toggleInfo}
              aria-haspopup="dialog"
              aria-expanded={isOpen}
              aria-label={t("status.rangesFor", { sensor: name })}
              title={t("status.rangesFor", { sensor: name })}
              className="relative z-[2] inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-[10px] text-[var(--mu)] hover:bg-[var(--st)] hover:text-[var(--tx)]"
            >
              <Icon name="info" size={20} />
            </button>
            {isOpen && (
              <SensorInfoPopover
                panelRef={panelRef}
                sensorName={name}
                sections={referenceSections(meta.key, activeStorage)}
                unit={meta.unit}
                decimals={meta.decimals}
                basisValue={basis}
                currentStatus={currentStatus}
                align={align}
                onClose={() => close(true)}
              />
            )}
          </div>
        </div>
      </div>

      {view.isLastValid && view.lastValidAt && (
        <p className="m-0 mt-1 text-xs text-[var(--mu)]">
          {t("card.lastValid", { time: formatDateTime(locale, Date.parse(view.lastValidAt)) })}
        </p>
      )}

      <p
        className={`m-0 mt-1 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--tx2)] ${
          view.isLastValid ? "opacity-60" : ""
        }`}
      >
        {change && (
          <Icon
            name={change.direction === "up" ? "arrowUp" : change.direction === "down" ? "arrowDown" : "dash"}
            size={16}
          />
        )}
        <span>{changeText}</span>
      </p>

      {view.gaugePercent !== null && (
        <div aria-hidden="true" className="relative mt-3.5 flex h-2 w-full gap-0.5">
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
            className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-[var(--t)] bg-[var(--tx)] shadow-[0_0_0_1px_var(--tx)]"
            style={{ left: `${view.gaugePercent}%` }}
          />
        </div>
      )}

      {atMs !== null && (
        <p className="m-0 mt-1 text-xs text-[var(--mu)]">
          {t("card.at", { time: formatDateTime(locale, atMs) })}
        </p>
      )}

      {/* Seluruh kartu bisa diklik: ::after tombol menutupi kartu; tombol info berada di atasnya. */}
      <div className="mt-auto pt-4">
        <button
          type="button"
          onClick={onSelect}
          aria-pressed={selected}
          aria-label={`${pickLabel} · ${name}`}
          className={`flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-[10px] border border-[color:var(--c)] px-3 text-left text-[13px] font-semibold after:absolute after:inset-0 after:rounded-2xl after:content-[''] ${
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
