"use client";

import { formatNumber } from "../../../../client/i18n/format";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import {
  CLIMATE_SENSORS,
  GAS_SENSORS,
  type ResultSensor,
  type SessionResult,
} from "../../model/result-view.ts";
import { HINT, SUBTITLE, TITLE } from "../wizard/styles.ts";

// Nama, keterangan, satuan, dan desimal sama dengan kartu sensor dashboard.
export const SENSOR_META = {
  mq137: { colorClass: "c-mq137", name: "MQ-137", desc: "sensor.mq137Gas", unit: "ADC", decimals: 0 },
  mq136: { colorClass: "c-mq136", name: "MQ-136", desc: "sensor.mq136Gas", unit: "ADC", decimals: 0 },
  mq4: { colorClass: "c-mq4", name: "MQ-4", desc: "sensor.mq4Gas", unit: "ADC", decimals: 0 },
  temperature: { colorClass: "c-temp", name: null, nameKey: "sensor.temp", desc: "sensor.tempGas", unit: "°C", decimals: 1 },
  humidity: { colorClass: "c-hum", name: null, nameKey: "sensor.hum", desc: "sensor.humGas", unit: "% RH", decimals: 1 },
} as const;

/** Ringkasan fase sampel per sensor: terendah, tertinggi, rata-rata. */
export default function ResultSummary({
  kind,
  metrics,
}: {
  kind: "gas" | "climate";
  metrics: SessionResult["metrics"];
}) {
  const { t, locale } = useI18n();
  const sensors: readonly ResultSensor[] = kind === "gas" ? GAS_SENSORS : CLIMATE_SENSORS;
  return (
    <div className="flex flex-col gap-2">
      <h3 className={TITLE}>
        {t(kind === "gas" ? "detail.result.gasSummary" : "detail.result.climateSummary")}
      </h3>
      <div className={`grid gap-3 ${kind === "gas" ? "xl:grid-cols-3" : "md:grid-cols-2"}`}>
        {sensors.map((key) => {
          const meta = SENSOR_META[key];
          const values = [
            [t("stats.lowest"), metrics.min[key]],
            [t("stats.highest"), metrics.max[key]],
            [t("stats.average"), metrics.avg[key]],
          ] as const;
          return (
            // Warna kartu sensor dashboard: latar `--t`, garis atas `--c`.
            <section
              key={key}
              className={`${meta.colorClass} flex min-w-0 flex-col gap-3 rounded-2xl border border-t-4 border-[var(--bd)] border-t-[color:var(--c)] bg-[var(--t)] p-4`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className={`${SUBTITLE} text-[var(--tx2)]`}>{meta.name ?? t(meta.nameKey)}</h4>
                <span className="text-sm leading-5 text-[var(--mu)]">{t(meta.desc)}</span>
              </div>
              <dl className="m-0 grid grid-cols-3 gap-2">
                {values.map(([label, value]) => (
                  <div key={label} className="min-w-0">
                    <dt className={`${HINT} break-words`}>{label}</dt>
                    <dd className="m-0 flex flex-wrap items-baseline gap-x-1">
                      <b className="text-xl font-bold leading-7 text-[var(--tx)] md:text-2xl md:leading-8">
                        {value === null ? "—" : formatNumber(locale, value, meta.decimals)}
                      </b>
                      {value !== null && (
                        <span className="text-sm font-semibold leading-5 text-[var(--tx2)]">{meta.unit}</span>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          );
        })}
      </div>
    </div>
  );
}
