"use client";

import { useState } from "react";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { Icon } from "../../../../components/shell/dashboard/icons";
import { BUTTON } from "../../../../components/ui/controls";
import { MAX_PHOTO_CAPTION_LENGTH, PHOTO_ACCEPT, PHOTO_MAX_BYTES, formatPhotoSize, isPhotoFile, isPhotoTooLarge } from "../../../../shared/dataset/dataset.ts";
import { formatMean, meanFormNumber } from "../../model/batch-wizard.ts";
import type { PhotoSlot, TestForm } from "../../model/wizard-testing.ts";
import { HINT, INPUT, LABEL, NOTE, SUBTITLE, WARNING } from "./styles.ts";

const ROW = "grid items-center gap-2 border-t border-[var(--bd)] py-3 md:grid-cols-[96px_160px_minmax(0,1fr)_minmax(0,1.4fr)] md:gap-4";

export default function MeasurementRows({
  form,
  cold,
  onChange,
}: {
  form: TestForm;
  cold: boolean;
  onChange: (patch: (form: TestForm) => Partial<TestForm>) => void;
}) {
  const { t } = useI18n();
  const count = form.temps.length;
  const [rejected, setRejected] = useState<{ row: number; text: string } | null>(null);
  const setSlot = (index: number, patch: Partial<PhotoSlot>) =>
    onChange((f) => ({ slots: f.slots.map((s, i) => (i === index ? { ...s, ...patch } : s)) }));
  const pick = (index: number, file: File | undefined) => {
    if (!file) return;
    if (!isPhotoFile(file)) return setRejected({ row: index, text: t("wizard.photo.skipped") });
    if (isPhotoTooLarge(file.size))
      return setRejected({ row: index, text: t("wizard.photo.tooLarge", { size: formatPhotoSize(PHOTO_MAX_BYTES) }) });
    setRejected(null);
    const previous = form.slots[index].preview;
    if (previous) URL.revokeObjectURL(previous);
    setSlot(index, { file, preview: URL.createObjectURL(file) });
  };
  const photo = (index: number, name: string) => {
    const slot = form.slots[index];
    return (
      <>
        <label className="flex min-w-0 cursor-pointer items-center gap-2 rounded-lg focus-within:ring-2 focus-within:ring-[var(--navontx)]">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-dashed border-[var(--ctl)] bg-[var(--inp)] text-[var(--mu)]">
            {slot.preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={slot.preview} alt={t("wizard.measure.photoOf", { name })} className="h-full w-full object-cover" />
            ) : (
              <Icon name="camera" size={20} />
            )}
          </span>
          <input
            type="file"
            accept={PHOTO_ACCEPT}
            aria-label={t("wizard.measure.photoOf", { name })}
            className="sr-only"
            onChange={(e) => {
              pick(index, e.target.files?.[0]);
              // Berkas yang sama boleh dipilih lagi setelah ditolak.
              e.target.value = "";
            }}
          />
          <span className={BUTTON}>{t("wizard.measure.upload")}</span>
        </label>
        <input
          type="text"
          maxLength={MAX_PHOTO_CAPTION_LENGTH}
          aria-label={t("wizard.measure.captionOf", { name })}
          value={slot.caption}
          onChange={(e) => setSlot(index, { caption: e.target.value })}
          className={INPUT}
        />
        {rejected?.row === index && (
          <p role="alert" className={`${WARNING} md:col-span-full`}>
            {rejected.text}
          </p>
        )}
      </>
    );
  };
  const mean = meanFormNumber(form.temps);
  return (
    <div className="flex flex-col gap-3">
      <div>
        <h3 className={SUBTITLE}>{t("wizard.measure.title")}</h3>
        <p className={HINT}>{t("wizard.measure.desc")}</p>
      </div>
      <label className="flex max-w-md flex-col gap-2" htmlFor="sampleCount">
        <span className={LABEL}>{t(cold ? "wizard.measure.countCold" : "wizard.measure.countRoom")}</span>
        <input id="sampleCount" readOnly value={t("wizard.rows.count", { count })} className={INPUT} />
        <span className={HINT}>{t("wizard.measure.countHint")}</span>
      </label>
      <div>
        <div aria-hidden="true" className={`hidden pb-2 text-xs font-semibold leading-4 text-[var(--mu)] md:grid md:grid-cols-[96px_160px_minmax(0,1fr)_minmax(0,1.4fr)] md:gap-4`}>
          <span>{t("wizard.measure.shrimp")}</span>
          <span>{t("wizard.measure.temp")}</span>
          <span>{t("wizard.measure.photo")}</span>
          <span>{t("wizard.photo.caption")}</span>
        </div>
        {form.temps.map((temp, i) => {
          const name = t("wizard.measure.row", { n: i + 1 });
          return (
            <div key={i} className={ROW}>
              <span className={LABEL}>{name}</span>
              <input
                type="number"
                step="any"
                lang="en"
                inputMode="decimal"
                aria-label={t("wizard.row.temp", { n: i + 1 })}
                value={temp}
                onChange={(e) => {
                  const value = e.target.value;
                  onChange((f) => ({ temps: f.temps.map((x, j) => (j === i ? value : x)) }));
                }}
                className={INPUT}
              />
              {photo(i, name)}
            </div>
          );
        })}
        <div className={ROW}>
          <span className={LABEL}>{t("wizard.measure.mean")}</span>
          <input readOnly aria-label={t("wizard.rows.meanTemp")} value={formatMean(mean) || "—"} className={INPUT} />
          <span className={`${HINT} md:col-span-2`}>{t("wizard.measure.meanHint", { count })}</span>
        </div>
        <div className={ROW}>
          <span className={LABEL}>{t("wizard.measure.weight")}</span>
          <input
            type="number"
            step="any"
            lang="en"
            inputMode="decimal"
            aria-label={t("wizard.field.totalWeight")}
            value={form.weight}
            onChange={(e) => {
              const weight = e.target.value;
              onChange(() => ({ weight }));
            }}
            className={INPUT}
          />
          {photo(count, t("wizard.measure.weight"))}
        </div>
      </div>
      <p className={HINT}>{t("wizard.measure.decimal")}</p>
      <p className={NOTE}>{t("wizard.measure.format", { format: "kegiatan-udang<no>-tahap<no>-sr/sd" })}</p>
    </div>
  );
}
