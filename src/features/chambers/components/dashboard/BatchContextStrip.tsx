"use client";

import Link from "next/link";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { Icon } from "../../../../components/shell/dashboard/icons";
import { stripView, type StripGroup } from "../../client/batch-context";
import type { ChamberContext } from "../../../../shared/telemetry/context.ts";

export interface BatchContextStripProps {
  context: ChamberContext | null;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
}

const SECTION =
  "flex flex-wrap items-center gap-x-10 gap-y-4 rounded-[14px] border border-[var(--bd)] bg-[var(--nav)] px-4 py-3.5 sm:px-5";
const LABEL = "text-xs font-semibold tracking-[0.02em] text-[var(--mu)]";
const VALUE = "inline-flex min-h-7 items-center text-base font-bold text-[var(--tx)]";
/** Area sentuh 44 px tanpa menambah tinggi strip. */
const LINK_VALUE = `${VALUE} -my-2 min-h-11 no-underline hover:underline`;
const GROUP_EDGE: Record<StripGroup["badge"], string> = {
  SR: "border-l-[color:var(--navontx)]",
  SD: "border-l-[color:var(--sd)]",
};

/** Strip batch di bawah judul: batch, lokasi, dan satu kotak per grup yang sudah bertahap. */
export default function BatchContextStrip({
  context,
  isLoading,
  error,
  onRetry,
}: BatchContextStripProps) {
  const { t } = useI18n();

  if (!context) {
    return (
      <section aria-label={t("context.label")} className={SECTION}>
        {error ? (
          <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-[var(--tx)]">
            <span>{t("context.error")}</span>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex min-h-11 cursor-pointer items-center rounded-[10px] border border-current px-3.5 text-sm font-semibold hover:bg-[var(--hov)]"
            >
              {t("nav.retry")}
            </button>
          </div>
        ) : (
          <p role={isLoading ? "status" : undefined} className="text-sm text-[var(--mu)]">
            {t("context.loading")}
          </p>
        )}
      </section>
    );
  }

  const view = stripView(context);
  if (view.kind === "none") {
    return (
      <section aria-label={t("context.label")} className={SECTION}>
        <p className="text-sm text-[var(--mu)]">{t("context.none")}</p>
      </section>
    );
  }

  return (
    <section aria-label={t("context.label")} className={SECTION}>
      <div className="flex flex-wrap items-start gap-x-12 gap-y-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className={LABEL}>{t(view.labelKey)}</span>
          <Link href={view.href} className={`${LINK_VALUE} v2-mono`}>
            {view.batchId}
          </Link>
        </div>
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className={LABEL}>{t("context.location")}</span>
          <span className={VALUE}>{view.marketSource ?? "—"}</span>
        </div>
      </div>
      {view.groups.length > 0 && (
        <ul className="m-0 flex min-w-0 flex-[1_1_560px] list-none flex-wrap gap-3 p-0">
          {view.groups.map((group) => {
            const name = t(group.nameKey);
            const stage = t("context.stageNumber", { stage: group.stageNumber });
            return (
              <li
                key={group.storageCondition}
                className={`flex min-w-0 flex-[1_1_280px] items-center justify-between gap-3 rounded-xl border border-l-4 border-[var(--bd)] bg-[var(--st)] py-3 pl-4 pr-3.5 ${GROUP_EDGE[group.badge]}`}
              >
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="flex items-center gap-2 text-[13px] font-semibold text-[var(--mu)]">
                    <b className="rounded-md border border-[var(--bd)] bg-[var(--bg)] px-[7px] py-px text-xs font-bold tracking-[0.04em] text-[var(--tx)]">
                      {group.badge}
                    </b>
                    {name}
                  </span>
                  <span className="whitespace-nowrap text-lg font-bold text-[var(--tx)]">
                    {stage}
                    <small className="v2-mono ml-1.5 text-[13px] font-semibold text-[var(--mu)]">
                      {group.timepointCode}
                    </small>
                  </span>
                </div>
                <Link
                  href={view.href}
                  aria-label={`${t("context.viewDetails")} · ${name} · ${stage}`}
                  className="inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-current px-3.5 text-sm font-semibold text-[var(--tx)] no-underline hover:bg-[var(--hov)]"
                >
                  <span>{t("context.viewDetails")}</span>
                  <Icon name="arrowRight" size={16} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
