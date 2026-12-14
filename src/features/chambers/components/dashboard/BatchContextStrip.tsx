"use client";

import Link from "next/link";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { Icon } from "../../../../components/shell/dashboard/icons";
import { stripView, type StripGroup } from "../../client/batch-context";
import type { ChamberContext } from "../../../../shared/telemetry/context.ts";
import { BUTTON, CONTROL_ICON } from "../../../../components/ui/controls";

export interface BatchContextStripProps {
  context: ChamberContext | null;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  /** Jendela riwayat: "tidak ada pengujian" berlaku untuk waktu itu, bukan sekarang. */
  isHistory: boolean;
}

const SECTION =
  "box-border flex min-h-12 flex-wrap items-center gap-x-8 gap-y-2 rounded-2xl border border-[var(--bd)] bg-[var(--nav)] px-4 py-2 sm:px-6";
const LABEL = "text-xs font-semibold leading-4 tracking-[0.02em] text-[var(--mu)]";
const VALUE = "inline-flex items-center text-base font-bold leading-6 text-[var(--tx)]";
const GROUP_EDGE: Record<StripGroup["badge"], string> = {
  SR: "border-l-[color:var(--navontx)]",
  SD: "border-l-[color:var(--sd)]",
};

/**
 * Strip batch di bawah judul. Hanya kondisi nyata: batch, lokasi, dan tahap
 * tampil saat ada sesi pengukuran yang berjalan; tanpa sesi, strip menyatakan
 * tidak ada pengujian.
 */
export default function BatchContextStrip({
  context,
  isLoading,
  error,
  onRetry,
  isHistory,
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
              className={BUTTON}
            >
              {t("nav.retry")}
            </button>
          </div>
        ) : (
          <p role={isLoading ? "status" : undefined} className="m-0 text-sm text-[var(--mu)]">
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
        <p role="status" className="m-0 flex items-center gap-2 text-sm font-medium leading-5 text-[var(--tx)]">
          <Icon name="info" size={20} className="shrink-0 text-[var(--mu)]" />
          <span>{t(isHistory ? "context.noTestAt" : "context.noTest")}</span>
        </p>
      </section>
    );
  }

  return (
    <section aria-label={t("context.label")} className={SECTION}>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-1">
        <div className="flex min-w-0 flex-col">
          <span className={LABEL}>{t("context.batch")}</span>
          {/* Area sentuh 44 px tanpa menambah tinggi strip. */}
          <Link href={view.href} className={`${VALUE} v2-mono -my-2 min-h-10 no-underline hover:underline`}>
            {view.batchId}
          </Link>
        </div>
        <div className="flex min-w-0 flex-col">
          <span className={LABEL}>{t("context.location")}</span>
          <span className={VALUE}>{view.marketSource ?? "—"}</span>
        </div>
      </div>
      {view.groups.length > 0 && (
        <ul className="m-0 flex min-w-0 flex-1 list-none flex-wrap gap-2 p-0">
          {view.groups.map((group) => {
            const name = t(group.nameKey);
            const stage = t("context.stageNumber", { stage: group.stageNumber });
            return (
              <li
                key={group.storageCondition}
                className={`flex min-w-0 flex-[1_1_300px] items-center justify-between gap-3 rounded-xl border border-l-4 border-[var(--bd)] bg-[var(--st)] py-1 pl-4 pr-1 ${GROUP_EDGE[group.badge]}`}
              >
                <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-[var(--mu)]">
                  <b className="rounded-md border border-[var(--bd)] bg-[var(--bg)] px-2 py-0.5 text-xs font-bold tracking-[0.04em] text-[var(--tx)]">
                    {group.badge}
                  </b>
                  {name}
                  <span className="whitespace-nowrap text-base font-bold text-[var(--tx)]">
                    {stage}
                    <small className="v2-mono ml-2 text-xs font-semibold text-[var(--mu)]">
                      {group.timepointCode}
                    </small>
                  </span>
                  {group.active && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--onbg)] px-2 py-0.5 text-xs font-bold text-[var(--ontx)]">
                      <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[var(--onbd)]" />
                      {t("context.testing")}
                    </span>
                  )}
                </span>
                <Link
                  href={view.href}
                  aria-label={`${t("context.viewDetails")} · ${name} · ${stage}`}
                  className={BUTTON}
                >
                  <span>{t("context.viewDetails")}</span>
                  <Icon name="arrowRight" size={CONTROL_ICON} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
