"use client";

import { errorText } from "../../../client/i18n/error-text.ts";
import { useI18n } from "../../../client/i18n/I18nProvider";
import { formatMean, meanFormNumber, VISUAL_CHECK_VALUES, type WizardErrors } from "../model/batch-wizard.ts";
import { errorKey } from "../model/wizard-view.ts";
import { ERROR, GRID, HINT, INPUT, LABEL, NOTE } from "./wizard/styles.ts";

const HEAD = "sticky top-0 bg-[var(--st)] p-2 text-left text-xs font-semibold uppercase leading-4 text-[var(--mu)]";

/**
 * Data per udang: suhu, panjang, dan temuan visual tiap ekor. Suhu awal dan
 * panjang kelompok diturunkan dari rata-ratanya, jadi hanya dibaca. Berat
 * ditimbang sekaligus untuk semua udang.
 */
export default function ShrimpMeasurementFields({
  count,
  temperatures,
  lengths,
  visuals = [],
  fallbackVisual = "normal",
  errors,
  onChangeRow,
}: {
  count: number;
  temperatures: readonly string[];
  lengths: readonly string[];
  visuals?: readonly string[];
  /** Temuan untuk baris yang belum dipilih (draf lama). */
  fallbackVisual?: string;
  errors: WizardErrors;
  onChangeRow: (index: number, patch: { temperature?: string; length?: string; visual?: string }) => void;
}) {
  const { t, locale } = useI18n();
  const text = (message: string) => {
    const key = errorKey(message);
    return key ? t(key) : errorText(locale, message);
  };
  const number = (kind: "temp" | "length", index: number) => {
    const key = `shrimp${kind === "temp" ? "Temp" : "Length"}-${index + 1}`;
    return (
      <>
        <input
          id={key}
          type="number"
          step="any"
          lang="en"
          inputMode="decimal"
          required
          aria-label={t(kind === "temp" ? "wizard.row.temp" : "wizard.row.length", { n: index + 1 })}
          aria-invalid={Boolean(errors[key])}
          aria-describedby={errors[key] ? `${key}-error` : undefined}
          value={(kind === "temp" ? temperatures : lengths)[index] ?? ""}
          onChange={(e) => onChangeRow(index, kind === "temp" ? { temperature: e.target.value } : { length: e.target.value })}
          className={INPUT}
        />
        {errors[key] && (
          <span id={`${key}-error`} role="alert" className={ERROR}>
            {text(errors[key])}
          </span>
        )}
      </>
    );
  };
  const summary = (id: string, label: string, value: number | null) => (
    <label className="flex flex-col gap-2" htmlFor={id}>
      <span className={LABEL}>{label}</span>
      <input id={id} readOnly value={formatMean(value) || "—"} className={INPUT} />
    </label>
  );
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className={LABEL}>{t("wizard.rows.title")}</span>
        <span className={HINT}>{t("wizard.rows.count", { count })}</span>
      </div>
      <p className={HINT}>{t("wizard.rows.desc")}</p>
      {count === 0 ? (
        <p className={NOTE}>{t("wizard.rows.empty")}</p>
      ) : (
        <div
          role="region"
          aria-label={t("wizard.rows.title")}
          tabIndex={0}
          className="max-h-96 overflow-auto rounded-xl border border-[var(--bd)]"
        >
          <table className="w-full min-w-[32rem] border-collapse">
            <thead>
              <tr>
                <th scope="col" className={HEAD}>{t("wizard.rows.no")}</th>
                <th scope="col" className={HEAD}>{t("wizard.rows.temp")}</th>
                <th scope="col" className={HEAD}>{t("wizard.rows.length")}</th>
                <th scope="col" className={HEAD}>{t("wizard.rows.visual")}</th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: count }, (_, i) => (
                <tr key={i} className="border-t border-[var(--bd)] align-top">
                  <th scope="row" className="p-2 text-sm font-semibold leading-10 text-[var(--mu)]">{i + 1}</th>
                  <td className="p-2">{number("temp", i)}</td>
                  <td className="p-2">{number("length", i)}</td>
                  <td className="p-2">
                    <select
                      id={`shrimpVisual-${i + 1}`}
                      aria-label={t("wizard.row.visual", { n: i + 1 })}
                      aria-invalid={Boolean(errors[`shrimpVisual-${i + 1}`])}
                      value={visuals[i] || fallbackVisual}
                      onChange={(e) => onChangeRow(i, { visual: e.target.value })}
                      className={INPUT}
                    >
                      {!(visuals[i] || fallbackVisual) && <option value="" disabled>—</option>}
                      {VISUAL_CHECK_VALUES.map((value) => (
                        <option key={value} value={value}>
                          {t(`wizard.visual.${value}`)}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className={GRID}>
        {summary("initialTempC", t("wizard.rows.meanTemp"), meanFormNumber(temperatures.slice(0, count)))}
        {summary("shrimpLengthCm", t("wizard.rows.meanLength"), meanFormNumber(lengths.slice(0, count)))}
      </div>
    </div>
  );
}
