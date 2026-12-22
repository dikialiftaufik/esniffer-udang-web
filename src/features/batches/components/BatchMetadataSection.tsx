"use client";

import { useI18n } from "../../../client/i18n/I18nProvider";
import { errorText } from "../../../client/i18n/error-text.ts";
import Link from "next/link";
import { PencilIcon } from "../../../components/ui/icons";
import {
  coolerTempWarning,
  shrimpCountWarning,
} from "../model/batch-wizard.ts";
import type { BatchDetail } from "../model/view-types.ts";
import {
  
  DataPair,
  
  
  btnGhost,
  cardCls,
  formatWhen,
  durationText,
  num,
  numWithWarning,
} from "./detail-presentation.tsx";
const SOURCE_KEY = {
  market: "detail.source.market",
  supermarket: "detail.source.supermarket",
  farm: "detail.source.farm",
} as const;
const CONDITION_KEY = { alive: "detail.condition.alive", dead: "detail.condition.dead" } as const;
const VISUAL_KEY = {
  normal: "detail.visual.normal",
  melanosis: "detail.visual.melanosis",
  damaged: "detail.visual.damaged",
  mixed_species: "detail.visual.mixed",
} as const;

interface Props {
  isAdmin: boolean;
  batch: BatchDetail;
  sampleCountWarning: string | null;
  sampleCountText: string;
}

export default function BatchMetadataSection({
  isAdmin,
  batch,
  sampleCountWarning,
  sampleCountText,
}: Props) {
  const { t, locale } = useI18n();
  const shrimp = batch.shrimpMeasurements ?? [];
  const n = (v: number | null | undefined) => num(v, "", locale);
  const nw = (v: number | null | undefined, warning: string | null) =>
    numWithWarning(v, warning && errorText(locale, warning), "", locale);
  const visualText = (value: string | undefined) =>
    value && value in VISUAL_KEY ? t(VISUAL_KEY[value as keyof typeof VISUAL_KEY]) : value;
  const storage = (cold: boolean) => t(cold ? "detail.short.cold" : "detail.short.room");
  return (
    <>
      <div className={cardCls}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-mono font-bold text-white tracking-widest">
            {t("detail.meta.title")}
          </h3>
          <div className="flex items-center gap-2">
            <p className="text-[11px] font-mono text-white/45">
              {t("detail.meta.optional")}
            </p>
            {isAdmin && (
              <Link href={`/batches/${encodeURIComponent(batch.batchId)}/edit`} className={btnGhost}>
                <PencilIcon className="w-3.5 h-3.5" aria-hidden="true" />
                {t("detail.meta.edit")}
              </Link>
            )}
          </div>
        </div>

          <>
            <div>
              <p className="text-[11px] font-mono font-bold tracking-widest uppercase text-cyan-300/80">
                {t("detail.meta.procurement")}
              </p>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
                <DataPair
                  label={t("detail.meta.departedAt")}
                  value={
                    batch.departedAtUtc
                      ? formatWhen(locale, new Date(batch.departedAtUtc))
                      : "—"
                  }
                />
                <DataPair
                  label={t("detail.meta.coolerDeparture")}
                  value={nw( batch.coolerTempDepartureC,
                    coolerTempWarning(batch.coolerTempDepartureC),
                  )}
                />
                <DataPair
                  label={t("detail.meta.sourceType")}
                  value={batch.sourceType in SOURCE_KEY ? t(SOURCE_KEY[batch.sourceType as keyof typeof SOURCE_KEY]) : batch.sourceType}
                />
                <DataPair label={t("detail.meta.place")} value={batch.marketSource} />
                <DataPair label={t("detail.meta.origin")} value={batch.departureLocation || "—"} />
                <DataPair label={t("detail.meta.buyer")} value={batch.buyerName || "—"} />
                {isAdmin && <DataPair label={t("detail.meta.buyerEmail")} value={batch.buyerEmail || "—"} />}
              </dl>
            </div>

            <div>
              <p className="text-[11px] font-mono font-bold tracking-widest uppercase text-cyan-300/80">
                {t("detail.meta.condition")}
              </p>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
                <DataPair
                  label={t("detail.meta.boughtAt")}
                  value={formatWhen(locale, new Date(batch.procuredAtUtc))}
                />
                <DataPair
                  label={t("detail.meta.coolerMarket")}
                  value={nw( batch.coolerTempMarketC,
                    coolerTempWarning(batch.coolerTempMarketC),
                  )}
                />
                <DataPair
                  label={t("detail.meta.initialCondition")}
                  value={
                    batch.initialCondition in CONDITION_KEY
                      ? t(CONDITION_KEY[batch.initialCondition as keyof typeof CONDITION_KEY])
                      : batch.initialCondition
                  }
                />
                <DataPair
                  label={t("detail.meta.shrimpType")}
                  value={
                    batch.shrimpType
                      ? batch.shrimpType === "vaname"
                        ? "Vaname"
                        : "Windu"
                      : t("detail.meta.notRecorded")
                  }
                />
                <DataPair
                  label={t("detail.meta.totalCount")}
                  value={nw( batch.shrimpCount,
                    shrimpCountWarning(batch.shrimpCount),
                  )}
                />
                <DataPair
                  label={t("detail.meta.totalWeight")}
                  value={n(batch.totalWeightG)}
                />
                <DataPair
                  label={t("detail.meta.initialTemp")}
                  value={n(batch.initialTempC)}
                />
                <DataPair
                  label={t("detail.meta.length")}
                  value={n(batch.shrimpLengthCm)}
                />
              </dl>
              <p className="text-[11px] font-mono text-white/40 mt-1.5">
                {t("detail.meta.photoNote")}
              </p>
            </div>

            <div>
              <p className="text-[11px] font-mono font-bold tracking-widest uppercase text-cyan-300/80">
                {t("detail.meta.grouping")}
              </p>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
                <DataPair
                  label={t("detail.meta.arrivedAt")}
                  value={formatWhen(locale, new Date(batch.arrivedAtUtc))}
                />
                <DataPair
                  label={t("detail.meta.coolerLab")}
                  value={nw( batch.coolerTempLabC,
                    coolerTempWarning(batch.coolerTempLabC),
                  )}
                />
                <DataPair
                  label={t("detail.meta.perSession")}
                  value={
                    sampleCountWarning ? (
                      <>
                        {sampleCountText}{" "}
                        <span
                          role="status"
                          className="block text-[11px] font-normal text-amber-200"
                        >
                          {errorText(locale, sampleCountWarning)}
                        </span>
                      </>
                    ) : (
                      sampleCountText
                    )
                  }
                />
                <DataPair
                  label={t("detail.meta.visual")}
                  value={
                    new Set(batch.sampleGroups.map((g) => g.visualCheck))
                      .size === 1
                      ? visualText(batch.sampleGroups[0]?.visualCheck)
                      : batch.sampleGroups
                          .map(
                            (g) =>
                              `${storage(g.storageCondition === "cold")}: ${visualText(g.visualCheck)}`,
                          )
                          .join("; ") || "—"
                  }
                />
                <DataPair
                  label={t("detail.meta.duration")}
                  value={durationText(batch.procuredAtUtc, batch.arrivedAtUtc, locale)}
                />
              </dl>
            </div>
            {shrimp.length > 0 && (
              <div className="overflow-x-auto" role="region" aria-label={t("detail.meta.perShrimp")} tabIndex={0}>
                <table className="w-full min-w-[24rem] text-left text-xs font-mono text-white/85">
                  <caption className="text-left text-[11px] font-bold tracking-widest uppercase text-cyan-300/80 pb-1">
                    {t("detail.meta.perShrimp")}
                  </caption>
                  <thead className="text-white/55">
                    <tr>
                      <th scope="col" className="py-1">{t("detail.meta.no")}</th>
                      <th scope="col">{t("detail.meta.temp")}</th>
                      <th scope="col">{t("detail.meta.len")}</th>
                      <th scope="col">{t("detail.meta.finding")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shrimp.map((row) => (
                      <tr key={row.no} className="border-t border-white/10">
                        <th scope="row" className="py-1 font-semibold">{row.no}</th>
                        <td>{n(row.tempC)}</td>
                        <td>{n(row.lengthCm)}</td>
                        <td>{visualText(row.visualCheck)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
      </div>
    </>
  );
}
