"use client";

import { errorText } from "../../../../client/i18n/error-text.ts";
import { formatNumber } from "../../../../client/i18n/format";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { Icon } from "../../../../components/shell/dashboard/icons";
import type { SourceType } from "../../../../shared/dataset/batch-list.ts";
import { placeKey } from "../../client/batch-list.ts";
import { shrimpCountWarning } from "../../model/batch-wizard.ts";
import { decimalsFor } from "../../model/detail-view.ts";
import type { BatchDetail } from "../../model/view-types.ts";
import { PANEL, TITLE } from "../wizard/styles.ts";
import JourneyCards from "./JourneyCards";
import ShrimpTable from "./ShrimpTable";
import SummaryActions from "./SummaryActions";

export default function SummaryTab({
  batch,
  isAdmin,
  apiFetch,
}: {
  batch: BatchDetail;
  isAdmin: boolean;
  apiFetch: (input: string, init?: RequestInit) => Promise<Response>;
}) {
  const { t, locale } = useI18n();
  const place = batch.marketSource ? placeKey(batch.sourceType as SourceType, batch.marketSource) : null;
  const countWarning = shrimpCountWarning(batch.shrimpCount);
  const cards: { label: string; value: string; capitalize?: boolean; warning?: string | null }[] = [
    {
      label: t("detail.summary.place"),
      value: place ? t(place, { name: batch.marketSource }) : batch.marketSource || "—",
      capitalize: true,
    },
    {
      label: t("detail.summary.shrimpType"),
      value: batch.shrimpType ? (batch.shrimpType === "vaname" ? "Vaname" : "Windu") : "—",
    },
    {
      label: t("detail.summary.totalCount"),
      value: t("detail.count", { count: formatNumber(locale, batch.shrimpCount, 0) }),
      warning: countWarning && errorText(locale, countWarning),
    },
    {
      label: t("detail.summary.totalWeight"),
      value:
        batch.totalWeightG === null
          ? "—"
          : `${formatNumber(locale, batch.totalWeightG, decimalsFor(batch.totalWeightG, 0))} g`,
    },
  ];

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={TITLE}>{t("detail.summary.title")}</h2>
        <SummaryActions batch={batch} isAdmin={isAdmin} apiFetch={apiFetch} />
      </div>

      {/* Selalu seimbang: 2×2 di ponsel, satu baris berisi empat mulai 768 px. */}
      <dl className="m-0 grid grid-cols-2 gap-2 md:grid-cols-4">
        {cards.map((card) => (
          <div key={card.label} className={`${PANEL} min-w-0`}>
            <dt className="text-base font-semibold leading-6 text-[var(--mu)]">{card.label}</dt>
            <dd className={`m-0 break-words text-2xl font-bold leading-8 text-[var(--tx)] ${card.capitalize ? "capitalize" : ""}`}>{card.value}</dd>
            {card.warning && (
              <dd className="m-0 flex items-start gap-2 text-sm leading-5 text-[var(--wtx)]">
                <Icon name="alert" size={16} />
                {card.warning}
              </dd>
            )}
          </div>
        ))}
      </dl>

      <JourneyCards batch={batch} isAdmin={isAdmin} />
      <ShrimpTable batch={batch} />
    </div>
  );
}
