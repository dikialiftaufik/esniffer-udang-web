"use client";

import { formatNumber } from "../../../../client/i18n/format.ts";
import { errorText } from "../../../../client/i18n/error-text.ts";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { Icon, type IconName } from "../../../../components/shell/dashboard/icons.tsx";
import { BUTTON, CONTROL_ICON } from "../../../../components/ui/controls.ts";
import type { DeliveryQuality } from "../../../../shared/telemetry/delivery-quality.ts";

interface Props {
  scope: "stage" | "group";
  quality: DeliveryQuality | null;
  /** Hanya tahap: card "Total pembacaan". */
  totals?: { total: number; baseline: number; sample: number };
  status: "loading" | "error" | "ready";
  error?: string;
  onRetry: () => void;
  /** Tanpa padding luar, bila wadahnya sudah sejajar dengan isi halaman. */
  flush?: boolean;
}

interface Metric {
  icon: IconName;
  label: string;
  value: number | null;
  decimals: number;
  unit: string;
  note: string;
}

/**
 * Card "Kualitas Data" per tahap atau per kelompok. Nilai yang tidak bisa
 * dihitung tampil "—" tanpa satuan dan keterangan. Membawa `.v2` sendiri karena
 * dipakai juga di halaman lama, dan jumlah kolomnya mengikuti lebar wadahnya.
 */
export default function DataQualityCard({
  scope,
  quality,
  totals,
  status,
  error,
  onRetry,
  flush = false,
}: Props) {
  const { t, locale } = useI18n();
  const stage = scope === "stage";
  const num = (value: number | null | undefined, decimals = 0) =>
    formatNumber(locale, value ?? null, decimals);
  const maxGap = quality?.maxGapMs ?? null;

  const metrics: Metric[] = [
    ...(stage
      ? [
          {
            icon: "activity" as const,
            label: t("quality.total"),
            value: totals?.total ?? null,
            decimals: 0,
            unit: t("quality.total.unit"),
            note: totals
              ? t("quality.total.note", {
                  baseline: num(totals.baseline),
                  sample: num(totals.sample),
                })
              : "",
          },
        ]
      : []),
    {
      icon: "database",
      label: t("quality.completeness"),
      value: quality?.completenessPct ?? null,
      decimals: 1,
      unit: "%",
      note: stage
        ? t("quality.completeness.stage")
        : t("quality.completeness.group", {
            stored: num(quality?.stored),
            expected: num(quality?.expected),
          }),
    },
    {
      icon: "send",
      label: t("quality.delivery"),
      value: quality?.deliveryPct ?? null,
      decimals: 1,
      unit: "%",
      note: t("quality.delivery.note", { missing: num(quality?.missing) }),
    },
    {
      icon: "clock",
      label: t("quality.latency"),
      value: quality?.medianLatencyMs ?? null,
      decimals: 0,
      unit: "ms",
      note: t(stage ? "quality.latency.stage" : "quality.latency.group"),
    },
    {
      icon: "timer",
      label: t("quality.interval"),
      value: maxGap === null ? null : maxGap / 1000,
      decimals: 1,
      unit: t("quality.interval.unit"),
      note: stage
        ? t("quality.interval.stage")
        : t("quality.interval.group", { code: quality?.maxGapCode ?? "—" }),
    },
  ];

  return (
    <div className={`v2 @container flex flex-col gap-2 ${flush ? "" : "rounded-2xl p-4"}`}>
      {!stage && (
        <h3 className="m-0 text-xl font-bold leading-7">{t("quality.title")}</h3>
      )}
      {status === "error" ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--bd)] bg-[var(--nav)] p-4">
          <p role="alert" className="m-0 text-sm leading-5 text-[var(--danger)]">
            {errorText(locale, error ?? "")}
          </p>
          <button type="button" onClick={onRetry} className={BUTTON}>
            <Icon name="refresh" size={CONTROL_ICON} />
            {t("nav.retry")}
          </button>
        </div>
      ) : (
        <dl
          aria-busy={status === "loading"}
          className={`m-0 grid grid-cols-1 gap-2 @min-[480px]:grid-cols-2 ${
            stage ? "@min-[768px]:grid-cols-5" : "@min-[768px]:grid-cols-4"
          }`}
        >
          {metrics.map((m) => (
            <div
              key={m.icon}
              className="flex min-w-0 flex-col gap-2 rounded-xl border border-[var(--bd)] bg-[var(--nav)] p-4"
            >
              <dt className="flex items-center gap-2 text-base font-semibold leading-6 text-[var(--mu)] @min-[480px]:min-h-12">
                <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--navon)] text-[var(--navontx)]">
                  <Icon name={m.icon} size={CONTROL_ICON} />
                </span>
                {m.label}
              </dt>
              {status === "loading" ? (
                <dd className="m-0 h-8 w-24 rounded-lg bg-[var(--st)] motion-safe:animate-pulse" />
              ) : (
                <>
                  <dd className="m-0 text-2xl font-bold leading-8">
                    {num(m.value, m.decimals)}
                    {m.value !== null && (
                      <span className="text-sm font-semibold leading-5 text-[var(--mu)]">
                        {" "}
                        {m.unit}
                      </span>
                    )}
                  </dd>
                  {m.value !== null && m.note && (
                    <dd className="m-0 text-sm leading-5 text-[var(--mu)]">{m.note}</dd>
                  )}
                </>
              )}
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
