"use client";

import { useI18n } from "../../../../client/i18n/I18nProvider";
import { useHydrated } from "../../../../client/useHydrated";
import type { ChamberContext } from "../../../../shared/telemetry/context.ts";
import { rangeLabel } from "../../client/range-label";
import type { RangeKey, TimeWindow } from "../../client/ranges";
import { CARD_ORDER, SENSOR_CARDS } from "../../client/sensor-cards";
import type { SeriesKey } from "../../client/series";
import type { SensorCardsData } from "../../hooks/useSensorCards";
import SensorCard from "./SensorCard";

export interface SensorCardsProps {
  /**
   * Data kartu dari `useSensorCards`, dipanggil di halaman supaya ringkasan
   * rentang yang sama juga dipakai tile panel grafik (tanpa ambil dua kali).
   */
  cards: SensorCardsData;
  /** Jendela tunggal halaman (`resolveWindow`). */
  timeWindow: TimeWindow;
  /** Rentang terpilih; hanya untuk label "/ 15 mnt". */
  range: RangeKey;
  context: ChamberContext | null;
  selected: SeriesKey;
  onSelect: (sensor: SeriesKey) => void;
}

/** Lima kartu sensor; semua angkanya dihitung dari jendela waktu halaman. */
export default function SensorCards({
  cards,
  timeWindow,
  range,
  context,
  selected,
  onSelect,
}: SensorCardsProps) {
  const { t } = useI18n();
  const hydrated = useHydrated();
  const label = rangeLabel(range, t);
  // Akhir jendela bisa berasal dari jam (URL riwayat tanpa `start`, atau jendela
  // live yang berhenti di data terakhir); jam server dan browser berbeda, jadi
  // "Pada … WIB" baru ditulis setelah hidrasi agar HTML server tetap cocok.
  const atMs = !hydrated || timeWindow.anchor === "now" ? null : timeWindow.toMs;

  return (
    <section className="flex flex-col gap-3">
      <ul
        aria-label={t("card.listLabel")}
        aria-busy={cards.rangeState === "loading"}
        className="m-0 grid list-none grid-cols-5 gap-4 p-0 max-[1280px]:grid-cols-3 max-[760px]:grid-cols-2"
      >
        {CARD_ORDER.map((key) => (
          <SensorCard
            key={key}
            meta={SENSOR_CARDS[key]}
            view={cards.views[key]}
            rangeLabel={label}
            atMs={atMs}
            selected={selected === key}
            onSelect={() => onSelect(key)}
            median30s={cards.mq137Median30s}
            activeStorage={context?.activeSession?.storageCondition ?? null}
          />
        ))}
      </ul>
      {cards.failed && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-[var(--tx)]">
          <span>{t("card.error")}</span>
          <button
            type="button"
            onClick={cards.retry}
            className="inline-flex min-h-11 cursor-pointer items-center rounded-[10px] border border-current px-3.5 text-sm font-semibold hover:bg-[var(--hov)]"
          >
            {t("nav.retry")}
          </button>
        </div>
      )}
    </section>
  );
}
