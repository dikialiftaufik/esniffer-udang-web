"use client";

import { useI18n } from "../../../client/i18n/I18nProvider";
import { errorText } from "../../../client/i18n/error-text.ts";
import { useState } from "react";

interface QualityReport {
  checked: number;
  included: number;
  excluded: number;
  reasons: Record<string, number>;
  batchIssues: string[];
}
const REASON_KEY = {
  BATCH_UNLOCKED: "detail.quality.BATCH_UNLOCKED",
  SHRIMP_TYPE_MISSING: "detail.quality.SHRIMP_TYPE_MISSING",
  SESSION_MISSING: "detail.quality.SESSION_MISSING",
  SESSION_NOT_COMPLETE: "detail.quality.SESSION_NOT_COMPLETE",
  SESSION_DEVICE_MISSING: "detail.quality.SESSION_DEVICE_MISSING",
  RELATION_MISMATCH: "detail.quality.RELATION_MISMATCH",
  TIMEPOINT_MISMATCH: "detail.quality.TIMEPOINT_MISMATCH",
  TIME_NOT_SYNCED: "detail.quality.TIME_NOT_SYNCED",
  OUTSIDE_SESSION_WINDOW: "detail.quality.OUTSIDE_SESSION_WINDOW",
  OBSERVATION_INVALID: "detail.quality.OBSERVATION_INVALID",
  BASELINE_MISSING: "detail.quality.BASELINE_MISSING",
  BASELINE_FLAG_MISMATCH: "detail.quality.BASELINE_FLAG_MISMATCH",
  BASELINE_READING: "detail.quality.BASELINE_READING",
} as const;

export default function BatchQualityPanel({
  batchId,
  apiFetch,
}: {
  batchId: string;
  apiFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
}) {
  const { t, locale } = useI18n();
  const label = (reason: string) =>
    reason in REASON_KEY ? t(REASON_KEY[reason as keyof typeof REASON_KEY]) : null;
  const [report, setReport] = useState<QualityReport | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const request = async (download: boolean) => {
    setBusy(true);
    setError("");
    try {
      const response = await apiFetch(
        `/api/v1/batches/${encodeURIComponent(batchId)}/export?format=${download ? "ml" : "quality"}`,
      );
      if (!response.ok) {
        const body = await response.json();
        throw new Error(body.error?.message ?? "Pemeriksaan dataset gagal");
      }
      if (!download) {
        setReport((await response.json()).data);
        return;
      }
      const url = URL.createObjectURL(await response.blob());
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `ml-v1-${batchId}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Pemeriksaan dataset gagal",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <section
      className="p-5 rounded-2xl bg-white/10 border border-white/20 space-y-3"
      aria-label={t("detail.quality.title")}
    >
      <h3 className="font-mono font-bold text-white text-sm">
        {t("detail.quality.title")}
      </h3>
      <p className="text-xs text-white/65">
        {t("detail.quality.desc")}
      </p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => void request(false)}
          className="min-h-11 px-4 border border-cyan-400/40 rounded-xl text-xs text-cyan-100"
        >
          {t(busy ? "detail.processing" : "detail.quality.check")}
        </button>
        <button
          type="button"
          disabled={busy || !report?.included}
          onClick={() => void request(true)}
          className="min-h-11 px-4 border border-emerald-400/40 rounded-xl text-xs text-emerald-100 disabled:opacity-50"
        >
          {t("detail.quality.download")}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-rose-300">
          {errorText(locale, error)}
        </p>
      )}
      {report && (
        <div aria-live="polite" className="text-xs text-white/80 space-y-2">
          <p>
            {t("detail.quality.summary", { checked: report.checked, included: report.included, excluded: report.excluded })}
          </p>
          {report.batchIssues.map((reason) => (
            <p key={reason} className="text-amber-200">
              {label(reason) ?? reason}
            </p>
          ))}
          <ul className="space-y-1">
            {Object.entries(report.reasons).map(([reason, count]) => (
              <li key={reason}>
                {label(reason) ??
                  (reason.startsWith("SENSOR_INVALID_")
                    ? t("detail.quality.sensorInvalid", { sensor: reason.slice(15).toLowerCase() })
                    : reason)}
                : {count}
              </li>
            ))}
          </ul>
          <p className="text-white/50">
            {t("detail.quality.note")}
          </p>
        </div>
      )}
    </section>
  );
}
