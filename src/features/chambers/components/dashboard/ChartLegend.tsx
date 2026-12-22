"use client";

import { useI18n } from "../../../../client/i18n/I18nProvider";
import type { ChartType } from "../../client/chart-type";
import ChartGapsInfo from "./ChartGapsInfo";

/** Legenda seri: penanda menurut jenis grafik, rata-rata, penanda, dan ikon cara membaca. */
export default function ChartLegend({ type, legendName }: { type: ChartType; legendName: string }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs leading-4 text-[var(--mu)]">
      {type === "baseline" ? (
        <>
          <span className="inline-flex items-center gap-2">
            <i aria-hidden="true" className="inline-block h-3 w-3 rounded-sm bg-[var(--c)] opacity-60" />
            {legendName} · {t("chart.aboveAvg")}
          </span>
          <span className="inline-flex items-center gap-2">
            <i aria-hidden="true" className="inline-block h-3 w-3 rounded-sm bg-[var(--mu)] opacity-60" />
            {t("chart.belowAvg")}
          </span>
        </>
      ) : (
        <span className="inline-flex items-center gap-2">
          {type === "columns" || type === "range" ? (
            <i aria-hidden="true" className="inline-block h-3 w-3 rounded-sm bg-[var(--c)]" />
          ) : (
            <i aria-hidden="true" className="inline-block w-6 border-t-2 border-[var(--c)]" />
          )}
          {type === "range" ? `${legendName} · ${t("chartType.range")}` : legendName}
        </span>
      )}
      <span className="inline-flex items-center gap-2">
        <i aria-hidden="true" className="inline-block w-6 border-t-2 border-dashed border-[var(--lab)]" />
        {t("stats.average")}
      </span>
      <span className="inline-flex items-center gap-2">
        <i
          aria-hidden="true"
          className="inline-block h-3 w-3 rounded-full border-2 border-[var(--nav)] bg-[var(--c)] shadow-[0_0_0_1px_var(--c)]"
        />
        {t("chart.marks")}
      </span>
      {/* Cara membaca grafik di ujung baris legenda (satu tempat untuk
          "kunci" grafik), diringkas menjadi satu ikon info. */}
      <ChartGapsInfo />
    </div>
  );
}
