"use client";

import { formatNumber } from "../../../../client/i18n/format";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { decimalsFor } from "../../model/detail-view.ts";
import type { BatchDetail } from "../../model/view-types.ts";
import { CARD, SUBTITLE } from "../wizard/styles.ts";

const VISUAL_KEY = {
  normal: "detail.visual.normal",
  melanosis: "detail.visual.melanosis",
  damaged: "detail.visual.damaged",
  mixed_species: "detail.visual.mixed",
} as const;

// Ukuran sel sama dengan tabel "Data semua sensor" (`ReadingTable`).
const HEAD = "h-10 whitespace-nowrap pr-4 text-sm font-bold leading-5 text-[var(--mu)]";
const CELL = "py-2 pr-4 leading-6 text-[var(--tx)]";

/** Data per udang, lalu catatan yang hanya tampil bila terisi (termasuk data lab lama). */
export default function ShrimpTable({ batch }: { batch: BatchDetail }) {
  const { t, locale } = useI18n();
  const shrimp = batch.shrimpMeasurements ?? [];
  const num = (value: number | null, min = 1) =>
    value === null ? "—" : formatNumber(locale, value, decimalsFor(value, min));
  const visual = (value: string) =>
    value in VISUAL_KEY ? t(VISUAL_KEY[value as keyof typeof VISUAL_KEY]) : value || "—";
  const storage = (value: string) => t(value === "cold" ? "detail.short.cold" : "detail.short.room");

  const notes: { label: string; value: string }[] = [];
  for (const g of batch.sampleGroups) {
    const code = storage(g.storageCondition);
    // Tanpa baris per udang, temuan visual hanya tercatat di tingkat grup.
    if (!shrimp.length) notes.push({ label: `${t("detail.summary.finding")} (${code})`, value: visual(g.visualCheck) });
    const lab = [
      ["detail.summary.labTemp", g.labTempC, "°C"],
      ["detail.summary.weightBefore", g.labWeightBeforeG, "g"],
      ["detail.summary.weightAfter", g.labWeightAfterG, "g"],
    ] as const;
    for (const [key, value, unit] of lab) {
      if (value !== null) notes.push({ label: `${t(key)} (${code})`, value: `${num(value, 0)} ${unit}` });
    }
  }
  if (batch.rejectionNotes) notes.push({ label: t("detail.summary.rejection"), value: batch.rejectionNotes });

  return (
    <>
      {shrimp.length > 0 && (
        <section className={CARD}>
          <h3 className={SUBTITLE}>{t("detail.summary.perShrimp")}</h3>
          <div
            role="region"
            aria-label={t("detail.summary.perShrimp")}
            tabIndex={0}
            // `relative`: teks sr-only ikut tergulung, tidak melebarkan halaman.
            className="relative overflow-x-auto rounded-xl border border-[var(--bd)]"
          >
            <table className="w-full min-w-[36rem] border-collapse text-sm">
              <caption className="sr-only">{t("detail.summary.perShrimp")}</caption>
              <thead>
                <tr className="border-b border-[var(--bd)]">
                  <th scope="col" className={`${HEAD} pl-4 w-16 text-left`}>{t("detail.summary.no")}</th>
                  <th scope="col" className={`${HEAD} pl-4 w-1/4 text-right`}>{t("detail.summary.temp")}</th>
                  <th scope="col" className={`${HEAD} pl-4 w-1/4 text-right`}>{t("detail.summary.length")}</th>
                  <th scope="col" className={`${HEAD} pl-12 text-left`}>{t("detail.summary.finding")}</th>
                </tr>
              </thead>
              <tbody>
                {shrimp.map((row) => (
                  <tr key={row.no} className="border-b border-[var(--bd)] last:border-b-0">
                    <th scope="row" className={`${CELL} pl-4 v2-mono text-left font-medium`}>{row.no}</th>
                    <td className={`${CELL} pl-4 v2-mono text-right`}>{num(row.tempC)}</td>
                    <td className={`${CELL} pl-4 v2-mono text-right`}>{num(row.lengthCm)}</td>
                    <td className={`${CELL} pl-12`}>{visual(row.visualCheck)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {notes.length > 0 && (
        <section className={CARD}>
          <h3 className={SUBTITLE}>{t("detail.summary.other")}</h3>
          <dl className="m-0 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {notes.map((note) => (
              <div key={note.label} className="flex min-w-0 flex-col gap-2">
                <dt className="text-sm font-medium leading-5 text-[var(--mu)]">{note.label}</dt>
                <dd className="m-0 break-words text-base font-semibold leading-6 text-[var(--tx)]">{note.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </>
  );
}
