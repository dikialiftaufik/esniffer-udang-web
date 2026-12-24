"use client";

import { useState } from "react";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { Icon } from "../../../../components/shell/dashboard/icons";
import ConfirmModal from "../../../../components/ui/ConfirmModal";
import { BUTTON, BUTTON_DANGER, CONTROL_ICON } from "../../../../components/ui/controls";
import InfoPopover from "../../../../components/ui/InfoPopover";
import PhotoViewer from "../../../../components/ui/PhotoViewer";
import { MAX_PHOTO_CAPTION_LENGTH, PHOTO_ACCEPT, PHOTO_MAX_BYTES, formatPhotoSize, isPhotoFile, isPhotoTooLarge } from "../../../../shared/dataset/dataset.ts";
import { formatMean, meanFormNumber } from "../../model/batch-wizard.ts";
import type { PhotoSlot, TestForm } from "../../model/wizard-testing.ts";
import { HINT, INPUT, LABEL, SUBTITLE, WARNING } from "./styles.ts";

/**
 * Susunan mengikuti lebar kartu, bukan layar: menumpuk; dua kolom (suhu | foto,
 * keterangan di bawahnya) dari 480 px; satu baris tabel dari 720 px, lebar
 * minimum agar keterangan bawaan terbaca utuh.
 */
const ROW =
  "grid gap-2 border-t border-[var(--bd)] py-3 @min-[480px]:grid-cols-2 @min-[480px]:items-end @min-[480px]:gap-x-4 @min-[720px]:grid-cols-[80px_128px_248px_minmax(0,1fr)] @min-[720px]:items-center @min-[720px]:gap-4";
/** Selebar baris pada susunan dua kolom, satu sel pada baris tabel. */
const WIDE = "@min-[480px]:col-span-2 @min-[720px]:col-span-1";

/** Bagian isian yang dipakai baris pengukuran (Ambil data dan Edit tahap). */
type Rows = Pick<TestForm, "temps" | "weight" | "slots">;

export default function MeasurementRows({
  form,
  cold,
  onChange,
}: {
  form: Rows;
  cold: boolean;
  onChange: (patch: (form: Rows) => Partial<Rows>) => void;
}) {
  const { t } = useI18n();
  const count = form.temps.length;
  const [rejected, setRejected] = useState<{ row: number; text: string } | null>(null);
  const [viewing, setViewing] = useState<{ src: string; alt: string } | null>(null);
  // Foto pilihan yang menunggu konfirmasi hapus.
  const [removing, setRemoving] = useState<{ index: number; name: string } | null>(null);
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
  const remove = (index: number) => {
    const { preview } = form.slots[index];
    if (preview) URL.revokeObjectURL(preview);
    // Caption bawaan atau hasil suntingan tetap untuk foto penggantinya.
    setSlot(index, { file: null, preview: "" });
  };
  const photo = (index: number, name: string) => {
    const slot = form.slots[index];
    return (
      <>
        <div className="flex min-w-0 items-center gap-2">
          {/* Ada foto: miniatur memperbesar. Kosong: miniatur ikut memilih berkas. */}
          {slot.preview && (
            <button
              type="button"
              onClick={() => setViewing({ src: slot.preview, alt: slot.caption.trim() || t("wizard.measure.photoOf", { name }) })}
              aria-label={t("wizard.measure.zoom", { name })}
              title={t("wizard.measure.zoom", { name })}
              className="group relative h-16 w-16 shrink-0 cursor-zoom-in overflow-hidden rounded-lg border border-[var(--bd)] p-0"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={slot.preview} alt={t("wizard.measure.photoOf", { name })} className="h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:scale-105" />
              <span aria-hidden="true" className="absolute bottom-1 right-1 flex h-6 w-6 items-center justify-center rounded-lg bg-black/60 text-white">
                <Icon name="expand" size={CONTROL_ICON} />
              </span>
            </button>
          )}
          <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-lg @min-[720px]:flex-none focus-within:ring-2 focus-within:ring-[var(--navontx)]">
            {!slot.preview && (
              <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-dashed border-[var(--ctl)] bg-[var(--inp)] text-[var(--mu)]">
                <Icon name="camera" size={20} />
              </span>
            )}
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
            <span className={`${BUTTON} flex-1 whitespace-nowrap @min-[720px]:flex-none`}>
              <Icon name={slot.preview ? "refresh" : "upload"} size={CONTROL_ICON} />
              {t(slot.preview ? "wizard.measure.replace" : "wizard.measure.upload")}
            </span>
          </label>
          {slot.preview && (
            <button
              type="button"
              onClick={() => setRemoving({ index, name })}
              aria-label={`${t("detail.test.delete")}: ${t("wizard.measure.photoOf", { name })}`}
              title={t("detail.test.delete")}
              className={`${BUTTON_DANGER} w-10 shrink-0 px-0`}
            >
              <Icon name="trash" size={CONTROL_ICON} />
            </button>
          )}
        </div>
        <label className={`flex min-w-0 flex-col gap-2 ${WIDE}`}>
          <span className={`${LABEL} @min-[720px]:hidden`}>{t("wizard.photo.caption")}</span>
          <input
            type="text"
            maxLength={MAX_PHOTO_CAPTION_LENGTH}
            aria-label={t("wizard.measure.captionOf", { name })}
            value={slot.caption}
            onChange={(e) => setSlot(index, { caption: e.target.value })}
            className={INPUT}
          />
        </label>
        {rejected?.row === index && (
          <p role="alert" className={`${WARNING} @min-[480px]:col-span-full`}>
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
      </label>
      <div className="@container">
        <div className="flex items-center justify-between gap-2 pb-2 text-sm font-semibold leading-5 text-[var(--mu)] @min-[720px]:grid @min-[720px]:grid-cols-[80px_128px_248px_minmax(0,1fr)] @min-[720px]:justify-start @min-[720px]:gap-4">
          <span aria-hidden="true" className="hidden @min-[720px]:block">{t("wizard.measure.shrimp")}</span>
          <span aria-hidden="true" className="hidden @min-[720px]:block">{t("wizard.measure.temp")}</span>
          <span aria-hidden="true" className="hidden @min-[720px]:block">{t("wizard.measure.photo")}</span>
          <span className="flex min-w-0 flex-1 items-center justify-between gap-2 @min-[720px]:justify-start">
            {t("wizard.photo.caption")}
            <InfoPopover
              label={t("wizard.measure.formatLabel")}
              text={t("wizard.measure.format", { format: "kegiatan-udang<no>-tahap<no>-sr/sd" })}
            />
          </span>
        </div>
        {form.temps.map((temp, i) => {
          const name = t("wizard.measure.row", { n: i + 1 });
          return (
            <div key={i} className={ROW}>
              <span className={`${LABEL} ${WIDE}`}>{name}</span>
              <label className="flex min-w-0 flex-col gap-2">
                <span className={`${LABEL} @min-[720px]:hidden`}>{t("wizard.measure.temp")}</span>
                <input
                  type="number"
                  step="any"
                  lang="en"
                  inputMode="decimal"
                  placeholder={t("wizard.measure.example", { value: "27.5" })}
                  aria-label={t("wizard.row.temp", { n: i + 1 })}
                  value={temp}
                  onChange={(e) => {
                    const value = e.target.value;
                    onChange((f) => ({ temps: f.temps.map((x, j) => (j === i ? value : x)) }));
                  }}
                  className={INPUT}
                />
              </label>
              {photo(i, name)}
            </div>
          );
        })}
        <div className={ROW}>
          <span className={`${LABEL} ${WIDE}`}>{t("wizard.measure.mean")}</span>
          <input readOnly aria-label={t("wizard.rows.meanTemp")} value={formatMean(mean) || "—"} className={INPUT} />
          <span className={`${HINT} @min-[480px]:self-center @min-[720px]:col-span-2`}>{t("wizard.measure.meanHint", { count })}</span>
        </div>
        <div className={ROW}>
          <span className={`${LABEL} ${WIDE}`}>{t("wizard.measure.weight")}</span>
          <label className="flex min-w-0 flex-col gap-2">
            <span className={`${LABEL} @min-[720px]:hidden`}>{t("wizard.field.totalWeight")}</span>
            <input
              type="number"
              step="any"
              lang="en"
              inputMode="decimal"
              placeholder={t("wizard.measure.example", { value: "478.5" })}
              aria-label={t("wizard.field.totalWeight")}
              value={form.weight}
              onChange={(e) => {
                const weight = e.target.value;
                onChange(() => ({ weight }));
              }}
              className={INPUT}
            />
          </label>
          {photo(count, t("wizard.measure.weight"))}
        </div>
      </div>
      {removing && (
        <ConfirmModal
          title={t("confirm.title")}
          message={t("capture.photo.unpickMessage", { name: removing.name })}
          confirmLabel={t("detail.test.delete")}
          cancelLabel={t("detail.cancel")}
          successMessage={t("capture.photo.unpicked")}
          onConfirm={() => remove(removing.index)}
          onCancel={() => setRemoving(null)}
        />
      )}
      {viewing && <PhotoViewer src={viewing.src} alt={viewing.alt} onClose={() => setViewing(null)} />}
      <p className={HINT}>{t("wizard.measure.decimal")}</p>
    </div>
  );
}
