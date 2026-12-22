"use client";

import { useEffect, useRef, useState } from "react";
import {
  MAX_PHOTO_CAPTION_LENGTH,
  PHOTO_ACCEPT,
  PHOTO_MAX_BYTES,
  formatPhotoSize,
  isPhotoFile,
  isPhotoOversize,
  isPhotoTooLarge,
} from "../../../shared/dataset/dataset.ts";
import { errorText } from "../../../client/i18n/error-text.ts";
import { useI18n } from "../../../client/i18n/I18nProvider";
import { Icon } from "../../../components/shell/dashboard/icons";
import { BUTTON, BUTTON_ICON, CONTROL_ICON } from "../../../components/ui/controls";
import { BOX, ERROR, HINT, INPUT, LABEL, WARNING } from "./wizard/styles.ts";
export interface PhotoGroup {
  files: File[];
  captions: string[];
}

/**
 * Pemilih foto wizard (butir 2): mengelola pratinjaunya sendiri lalu melapor
 * berkas + caption ke induk lewat onChange. Aturan file mengikuti foto batch:
 * JPG/JPEG/PNG tanpa batas ukuran (foto di atas 5 MB hanya diberi peringatan),
 * tiap foto wajib ber-caption.
 *
 * `initialCaptions` (dari draf yang dilanjutkan) hanya dibaca saat mount. Berkas
 * foto tidak tersimpan di draf, jadi caption-nya menunggu foto dipilih ulang dan
 * dipasangkan sesuai urutan; `captions` bisa lebih panjang dari `files`.
 */
export default function PhotosBlock({
  prefix,
  title,
  hint,
  error,
  initialCaptions = [],
  onChange,
}: {
  prefix: string;
  title: string;
  hint: string;
  error?: string;
  initialCaptions?: string[];
  onChange: (photos: PhotoGroup) => void;
}) {
  const previewRef = useRef<string[]>([]);
  useEffect(
    () => () => previewRef.current.forEach((url) => URL.revokeObjectURL(url)),
    [],
  );
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [captions, setCaptions] = useState<string[]>(initialCaptions);
  const [note, setNote] = useState("");
  const { t, locale } = useI18n();

  const select = (list: FileList | null, input: HTMLInputElement) => {
    const incoming = Array.from(list ?? []);
    // Ukuran tidak menyaring: yang ditolak hanya bukan JPG/JPEG/PNG atau di atas
    // pagar pengaman server. Batasnya baru disebut bila terlampaui.
    const images = incoming.filter((f) => isPhotoFile(f));
    const usable = images.filter((f) => !isPhotoTooLarge(f.size));
    const oversize = usable.filter((f) => isPhotoOversize(f.size));
    if (images.length < incoming.length) setNote(t("wizard.photo.skipped"));
    else if (usable.length < images.length)
      setNote(t("wizard.photo.tooLarge", { size: formatPhotoSize(PHOTO_MAX_BYTES) }));
    else setNote(oversize.length ? t("wizard.photo.slow", { count: oversize.length }) : "");
    const nextFiles = [...files, ...usable];
    const nextCaptions = Array.from(
      { length: Math.max(captions.length, nextFiles.length) },
      (_, i) => captions[i] ?? "",
    );
    setFiles(nextFiles);
    const added = usable.map((f) => URL.createObjectURL(f));
    previewRef.current.push(...added);
    setPreviews((prev) => [...prev, ...added]);
    setCaptions(nextCaptions);
    onChange({ files: nextFiles, captions: nextCaptions });
    input.value = "";
  };

  const remove = (index: number) => {
    URL.revokeObjectURL(previews[index]);
    const nextFiles = files.filter((_, i) => i !== index);
    const nextCaptions = captions.filter((_, i) => i !== index);
    setPreviews(previews.filter((_, i) => i !== index));
    setFiles(nextFiles);
    setCaptions(nextCaptions);
    onChange({ files: nextFiles, captions: nextCaptions });
  };

  const setCaption = (index: number, value: string) => {
    const next = captions.map((c, j) => (j === index ? value : c));
    setCaptions(next);
    onChange({ files, captions: next });
  };

  const waiting = captions.slice(files.length);

  const fileInput = (capture: boolean) => (
    <input
      type="file"
      accept={PHOTO_ACCEPT}
      multiple={!capture}
      capture={capture ? "environment" : undefined}
      className="sr-only"
      onChange={(e) => select(e.target.files, e.target)}
    />
  );

  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
      <legend className={`${LABEL} mb-2 p-0`}>{title}</legend>
      <div className="flex items-center justify-between gap-2">
        <p className={HINT}>{hint}</p>
        <span className={HINT}>{t("wizard.photo.count", { count: files.length })}</span>
      </div>
      {note && !error && <p className={WARNING} role="status">{note}</p>}
      {error && <p className={ERROR} role="alert">{errorText(locale, error)}</p>}
      {previews.map((src, i) => (
        <div key={src} className={`${BOX} flex-row items-center bg-[var(--st)]`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={t("wizard.photo.preview", { n: i + 1 })} className="h-16 w-16 shrink-0 rounded-lg object-cover" />
          <label className="flex min-w-0 flex-1 flex-col gap-1" htmlFor={`${prefix}-photo-caption-${i}`}>
            <span className={LABEL}>{t("wizard.photo.caption")}</span>
            <input
              id={`${prefix}-photo-caption-${i}`}
              type="text"
              maxLength={MAX_PHOTO_CAPTION_LENGTH}
              autoComplete="off"
              value={captions[i] ?? ""}
              aria-required="true"
              onChange={(e) => setCaption(i, e.target.value)}
              className={INPUT}
            />
          </label>
          <button type="button" onClick={() => remove(i)} aria-label={t("wizard.photo.remove", { n: i + 1 })} title={t("wizard.photo.remove", { n: i + 1 })} className={`${BUTTON_ICON} self-start`}>
            <Icon name="close" size={CONTROL_ICON} />
          </button>
        </div>
      ))}
      <label className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border border-dashed border-[var(--ctl)] bg-[var(--inp)] p-4 text-center focus-within:ring-2 focus-within:ring-[var(--navontx)]">
        {fileInput(false)}
        <Icon name="upload" size={20} />
        <span className={LABEL}>{t("wizard.photo.add")}</span>
        <span className={HINT}>{t("wizard.photo.multiple")}</span>
      </label>
      <label className={`${BUTTON} focus-within:ring-2 focus-within:ring-[var(--navontx)] md:hidden`}>
        {fileInput(true)}
        <Icon name="camera" size={CONTROL_ICON} />
        {t("wizard.photo.camera")}
      </label>
      {waiting.some((caption) => caption.trim()) && (
        <div className={HINT}>
          <p className="m-0">{t("wizard.photo.stored")}</p>
          <ul className="m-0">
            {waiting.map((caption, i) => (
              <li key={files.length + i}>
                {t("wizard.photo.number", { n: files.length + i + 1 })}: {caption.trim() || "—"}
              </li>
            ))}
          </ul>
        </div>
      )}
    </fieldset>
  );
}
