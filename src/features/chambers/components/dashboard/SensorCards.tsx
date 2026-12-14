"use client";

import { useI18n } from "../../../../client/i18n/I18nProvider";
import type { TimeWindow } from "../../client/ranges";
import { CARD_ORDER, READING_KEY, SENSOR_CARDS } from "../../client/sensor-cards";
import type { SensorDisplay, SensorKey } from "../../client/sensor-display";
import type { SeriesKey } from "../../client/series";
import type { SensorCardsData } from "../../hooks/useSensorCards";
import SensorCard from "./SensorCard";
import { BUTTON } from "../../../../components/ui/controls";

export interface SensorCardsProps {
  /**
   * Data kartu dari `useSensorCards`, dipanggil di halaman supaya ringkasan
   * rentang yang sama juga dipakai tile panel grafik (tanpa ambil dua kali).
   */
  cards: SensorCardsData;
  /** Jendela tunggal halaman (`resolveWindow`). */
  timeWindow: TimeWindow;
  /** Label rentang pendek untuk baris perubahan ("15 mnt", "rentang"). */
  rangeText: string;
  selected: SeriesKey;
  onSelect: (sensor: SeriesKey) => void;
  /** Nilai tampil per sensor dari /latest (`resolveSensorDisplays`). */
  displays: Record<SensorKey, SensorDisplay>;
}

/**
 * Nilai valid terakhir untuk kartu yang rentangnya tanpa nilai valid. Hanya di
 * jendela live: jendela riwayat tidak boleh memakai nilai dari waktu lain.
 */
function lastValidOf(display: SensorDisplay, anchor: TimeWindow["anchor"]) {
  if (anchor === "pinned" || !display.isLastValid || display.value === null || !display.at) return null;
  return { value: display.value, at: display.at };
}

/** Lima kartu sensor; semua angkanya dihitung dari jendela waktu halaman. */
export default function SensorCards({
  cards,
  timeWindow,
  rangeText,
  selected,
  onSelect,
  displays,
}: SensorCardsProps) {
  const { t } = useI18n();

  return (
    <section className="flex flex-col gap-3">
      <ul
        aria-label={t("card.listLabel")}
        aria-busy={cards.rangeState === "loading"}
        className="m-0 grid list-none grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5 [&>*:last-child]:col-span-2 md:[&>*:last-child]:col-span-1 p-0"
      >
        {CARD_ORDER.map((key) => (
          <SensorCard
            key={key}
            meta={SENSOR_CARDS[key]}
            view={cards.views[key]}
            rangeLabel={rangeText}
            selected={selected === key}
            onSelect={() => onSelect(key)}
            lastValid={lastValidOf(displays[READING_KEY[key]], timeWindow.anchor)}
          />
        ))}
      </ul>
      {cards.failed && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-[var(--tx)]">
          <span>{t("card.error")}</span>
          <button
            type="button"
            onClick={cards.retry}
            className={BUTTON}
          >
            {t("nav.retry")}
          </button>
        </div>
      )}
    </section>
  );
}
