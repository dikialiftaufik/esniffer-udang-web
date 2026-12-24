"use client";

import { useState, type ComponentType, type ReactNode } from "react";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import {
  CLIMATE_SENSORS,
  GAS_SENSORS,
  type ResultPoint,
  type ResultSensor,
  type SessionResult,
} from "../../model/result-view.ts";
import { PANEL, SUBTITLE } from "../wizard/styles.ts";
import ResultSummary, { SENSOR_META } from "./ResultSummary";

/** Grafik milik fitur chamber; dirangkai di route agar fitur tidak saling impor. */
export type ResultChart = ComponentType<{
  sensors: readonly ResultSensor[];
  fromZero?: boolean;
  tall?: boolean;
  label: string;
  legend?: ReactNode;
  readings: readonly ResultPoint[];
  startedAtUtc: string;
  endedAtUtc: string | null;
}>;

const TITLE_KEY = { temperature: "sensor.tempTitle", humidity: "sensor.humTitle" } as const;

/** Dua tab seperti tab detail kelompok: semua sensor tiap tab tampil sekaligus. */
export default function ResultCharts({
  chart: Chart,
  readings,
  session,
  metrics,
}: {
  chart: ResultChart;
  readings: ResultPoint[];
  session: SessionResult["session"];
  metrics: SessionResult["metrics"];
}) {
  const { t } = useI18n();
  const [tab, setTab] = useState<"gas" | "climate">("gas");
  const shared = { readings, startedAtUtc: session.startedAtUtc, endedAtUtc: session.endedAtUtc };

  return (
    // Tanpa kartu pembungkus: tiap kartu berdiri di latar halaman agar tidak putih di atas putih.
    <section className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label={t("detail.result.chartTabs")}
          className="grid min-w-0 grid-cols-2 border-b border-[var(--bd)] md:flex md:gap-2"
        >
          {(["gas", "climate"] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={tab === value}
              onClick={() => setTab(value)}
              className="-mb-px inline-flex min-h-10 min-w-0 cursor-pointer items-center justify-center border-b-2 border-transparent px-2 py-2 text-sm font-semibold leading-5 text-[var(--mu)] hover:bg-[var(--hov)] aria-pressed:border-[var(--navontx)] aria-pressed:text-[var(--navontx)] md:px-4"
            >
              {t(value === "gas" ? "detail.result.gasTab" : "detail.result.climateTab")}
            </button>
          ))}
        </div>
        <p className="m-0 flex items-center gap-2 text-sm leading-5 text-[var(--mu)]">
          <span aria-hidden="true" className="size-2 shrink-0 bg-[var(--navontx)] opacity-40" />
          {t("detail.result.shaded")}
        </p>
      </div>

      {tab === "gas" ? (
        <div className={PANEL}>
          <Chart
            {...shared}
            sensors={GAS_SENSORS}
            fromZero
            tall
            label={t("detail.result.gasTab")}
            legend={
              <ul className="m-0 flex list-none flex-wrap gap-4 p-0">
                {GAS_SENSORS.map((key) => (
                  <li
                    key={key}
                    className={`${SENSOR_META[key].colorClass} flex items-center gap-2 text-sm leading-5 text-[var(--mu)]`}
                  >
                    <span aria-hidden="true" className="h-1 w-4 rounded-lg bg-[var(--c)]" />
                    {SENSOR_META[key].name} · {t(SENSOR_META[key].desc)}
                  </li>
                ))}
              </ul>
            }
          />
        </div>
      ) : (
        <div className="grid gap-3 xl:grid-cols-2">
          {CLIMATE_SENSORS.map((key) => {
            const title = `${t(TITLE_KEY[key])} (${key === "temperature" ? "°C" : "% RH"})`;
            return (
              <div key={key} className={`${PANEL} min-w-0`}>
                <h3 className={SUBTITLE}>{title}</h3>
                <Chart {...shared} sensors={[key]} label={title} />
              </div>
            );
          })}
        </div>
      )}

      <ResultSummary kind={tab} metrics={metrics} />
    </section>
  );
}
