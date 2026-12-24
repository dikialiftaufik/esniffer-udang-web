"use client";

import { formatClock, formatDate, formatLongDate, formatNumber } from "../../../../client/i18n/format";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { Icon } from "../../../../components/shell/dashboard/icons";
import { coolerTempWarning, shrimpCountWarning } from "../../model/batch-wizard.ts";
import { decimalsFor } from "../../model/detail-view.ts";
import type { BatchDetail } from "../../model/view-types.ts";
import { durationBetween } from "../../model/wizard-view.ts";
import { CARD, SUBTITLE } from "../wizard/styles.ts";

const CONDITION_KEY = { alive: "detail.condition.alive", dead: "detail.condition.dead" } as const;

interface Row {
  label: string;
  value: string;
  /** Angka dan durasi memakai huruf monospace, seperti tabel "Data semua sensor". */
  numeric?: boolean;
  warn?: boolean;
}

export default function JourneyCards({ batch, isAdmin }: { batch: BatchDetail; isAdmin: boolean }) {
  const { t, locale } = useI18n();

  const when = (iso: string | null, format: typeof formatDate) => {
    if (!iso) return "—";
    const ms = Date.parse(iso);
    return `${format(locale, ms)}, ${formatClock(ms).slice(0, 5)}`;
  };
  const duration = (from: string | null, to: string) => {
    const d = from ? durationBetween(new Date(from), new Date(to)) : null;
    if (!d) return "—";
    return d.hours ? t("wizard.duration", d) : t("detail.summary.minutes", d);
  };
  const countRow = (label: string, storage: string): Row => {
    const count = batch.sampleGroups.find((g) => g.storageCondition === storage)?.sampleShrimpCount;
    return {
      label,
      value: count === undefined ? "—" : t("detail.count", { count: formatNumber(locale, count, 0) }),
      numeric: true,
      warn: shrimpCountWarning(count) !== null,
    };
  };

  const stages: { title: string; at: string | null; coolerLabel: string; cooler: number | null; rows: Row[] }[] = [
    {
      title: t("detail.summary.departure"),
      at: batch.departedAtUtc,
      coolerLabel: t("detail.summary.coolerDeparture"),
      cooler: batch.coolerTempDepartureC,
      rows: [
        { label: t("detail.summary.origin"), value: batch.departureLocation || "—" },
        { label: t("detail.summary.buyer"), value: batch.buyerName || "—" },
        ...(isAdmin ? [{ label: t("detail.summary.buyerEmail"), value: batch.buyerEmail || "—" }] : []),
      ],
    },
    {
      title: t("detail.summary.purchase"),
      at: batch.procuredAtUtc,
      coolerLabel: t("detail.summary.coolerMarket"),
      cooler: batch.coolerTempMarketC,
      rows: [
        {
          label: t("detail.summary.condition"),
          value:
            batch.initialCondition in CONDITION_KEY
              ? t(CONDITION_KEY[batch.initialCondition as keyof typeof CONDITION_KEY])
              : batch.initialCondition || "—",
        },
      ],
    },
    {
      title: t("detail.summary.arrival"),
      at: batch.arrivedAtUtc,
      coolerLabel: t("detail.summary.coolerLab"),
      cooler: batch.coolerTempLabC,
      rows: [
        { label: t("detail.summary.travel"), value: duration(batch.departedAtUtc, batch.arrivedAtUtc), numeric: true },
        countRow(t("detail.summary.countRoom"), "room_temp"),
        countRow(t("detail.summary.countCold"), "cold"),
      ],
    },
  ];
  // Selang antar tahap, ditampilkan di antara dua kartu.
  const gaps = [
    duration(batch.departedAtUtc, batch.procuredAtUtc),
    duration(batch.procuredAtUtc, batch.arrivedAtUtc),
  ];

  const badge = (
    <span className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-[var(--wbd)] bg-[var(--wbg)] px-2 text-sm font-semibold leading-6 text-[var(--wtx)]">
      <Icon name="alert" size={16} />
      {t("detail.summary.outOfRange")}
    </span>
  );

  return (
    <section className={CARD}>
      <h3 className={SUBTITLE}>
        {t("detail.summary.journey")}
      </h3>
      <div className="flex flex-col gap-2 xl:flex-row xl:items-stretch">
        {stages.map((stage, index) => {
          const warn = coolerTempWarning(stage.cooler) !== null;
          return (
            <div key={stage.title} className="contents">
              {index > 0 && (
                <div className="flex shrink-0 flex-col items-center justify-center gap-2 text-[var(--navontx)]">
                  <span aria-hidden="true" className="xl:hidden">
                    <Icon name="arrowDown" size={20} />
                  </span>
                  <span aria-hidden="true" className="hidden xl:block">
                    <Icon name="arrowRight" size={20} />
                  </span>
                  <span className="text-sm font-semibold leading-5 text-[var(--tx)]">{gaps[index - 1]}</span>
                </div>
              )}
              <article className="@container relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-[var(--av)] bg-[var(--inp)]">
                {/* Pita teal pekat: pembeda tahap dari latar section di kedua tema. */}
                <div className="flex items-center gap-2 bg-[var(--av)] px-3 py-3 text-[var(--avtx)] @min-[24rem]:px-4">
                  <span
                    aria-hidden="true"
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--avtx)] text-sm font-bold leading-5 text-[var(--av)]"
                  >
                    {index + 1}
                  </span>
                  <h4 className="m-0 text-base font-bold leading-6">{stage.title}</h4>
                  {/* Kartu sempit memakai nama bulan pendek agar judul dan waktu tetap sebaris. */}
                  <p className="m-0 ml-auto whitespace-nowrap font-medium">
                    <span className="text-sm leading-5 @min-[24rem]:hidden">{when(stage.at, formatDate)}</span>
                    <span className="hidden text-sm leading-5 @min-[24rem]:inline">{when(stage.at, formatLongDate)}</span>
                  </p>
                </div>
                <div className="p-4">
                  <div
                    className={`flex flex-col gap-2 rounded-lg border p-3 ${
                      warn ? "border-[var(--wbd)] bg-[var(--wbg)]" : "border-[var(--bd)] bg-[var(--st)]"
                    }`}
                  >
                    <span className="text-sm leading-5 text-[var(--lab)]">{stage.coolerLabel}</span>
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-2xl font-bold leading-8">
                        {stage.cooler === null
                          ? "—"
                          : `${formatNumber(locale, stage.cooler, decimalsFor(stage.cooler, 1))} °C`}
                      </span>
                      {warn && badge}
                    </span>
                  </div>
                </div>
                {/* Gaya sel sama dengan tabel "Data semua sensor"; judulnya di kiri, bukan di atas. */}
                <table className="w-full border-collapse border-t border-[var(--bd)] text-sm">
                  <caption className="sr-only">{stage.title}</caption>
                  <tbody>
                    {stage.rows.map((row) => (
                      <tr key={row.label} className="border-b border-[var(--bd)] last:border-b-0">
                        <th scope="row" className="px-4 py-2 text-left align-top font-bold leading-6 text-[var(--mu)]">
                          {row.label}
                        </th>
                        <td
                          className={`px-4 py-2 text-right align-top leading-6 text-[var(--tx)] ${
                            row.numeric ? "whitespace-nowrap" : "wrap-anywhere"
                          }`}
                        >
                          <span className="block">{row.value}</span>
                          {row.warn && badge}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </article>
            </div>
          );
        })}
      </div>
    </section>
  );
}
