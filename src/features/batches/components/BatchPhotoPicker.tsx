"use client";

import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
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
import ConfirmModal from "../../../components/ui/ConfirmModal";
import { BUTTON, BUTTON_DANGER, BUTTON_ICON, CONTROL_ICON } from "../../../components/ui/controls";
import PhotoViewer from "../../../components/ui/PhotoViewer";
import { useFileDrop } from "../../../components/ui/useFileDrop";
import { ERROR, HINT, INPUT, LABEL, WARNING } from "./wizard/styles.ts";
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
 * `initialFiles`/`initialCaptions` hanya dibaca saat mount (pindah tahap atau
 * draf dilanjutkan). Draf lama tanpa berkas menyisakan caption yang menunggu
 * foto dipilih ulang, jadi `captions` bisa lebih panjang dari `files`.
 */
export default function PhotosBlock({
  prefix,
  title,
  hint,
  error,
  initialCaptions = [],
  initialFiles = [],
  onChange,
  captionPlaceholder,
  renderExtra,
  inputRef,
}: {
  prefix: string;
  title: string;
  hint: string;
  error?: string;
  initialCaptions?: string[];
  initialFiles?: File[];
  onChange: (photos: PhotoGroup) => void;
  captionPlaceholder?: string | ((index: number) => string);
  /** Isi tambahan di bawah kolom caption tiap foto, mis. tombol unggah. */
  renderExtra?: (index: number) => ReactNode;
  /**
   * Bila diisi, induk membuka pemilih berkas lewat tombolnya sendiri: judul,
   * petunjuk, dan area unggah tidak dirender, hanya foto terpilih dan peringatan.
   */
  inputRef?: RefObject<HTMLInputElement | null>;
}) {
  const compact = inputRef !== undefined;
  const previewRef = useRef<string[]>([]);
  const [files, setFiles] = useState<File[]>(initialFiles);
  const [previews, setPreviews] = useState<string[]>([]);
  // Pratinjau dibuat di efek, bukan saat render, agar tidak tertinggal tercabut
  // ketika React memasang ulang komponen.
  useEffect(() => {
    previewRef.current = initialFiles.map((file) => URL.createObjectURL(file));
    setPreviews(previewRef.current.slice());
    return () => previewRef.current.forEach((url) => URL.revokeObjectURL(url));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hanya saat mount
  }, []);
  const [captions, setCaptions] = useState<string[]>(initialCaptions);
  const [note, setNote] = useState("");
  const [viewing, setViewing] = useState<number | null>(null);
  // Foto yang menunggu konfirmasi hapus.
  const [removing, setRemoving] = useState<number | null>(null);
  const { t, locale } = useI18n();

  const addFiles = (incoming: File[]) => {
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
  };

  const select = (list: FileList | null, input: HTMLInputElement) => {
    addFiles(Array.from(list ?? []));
    input.value = "";
  };

  const drop = useFileDrop(addFiles);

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
      ref={capture ? undefined : inputRef}
      type="file"
      accept={PHOTO_ACCEPT}
      multiple={!capture}
      capture={capture ? "environment" : undefined}
      className="sr-only"
      tabIndex={compact ? -1 : undefined}
      onChange={(e) => select(e.target.files, e.target)}
    />
  );

  return (
    <fieldset
      {...drop.handlers}
      className={`m-0 min-w-0 flex-col gap-2 border-0 p-0 ${compact && !previews.length && !note && !error ? "hidden" : "flex"}`}
    >
      <legend className={compact ? "sr-only" : `${LABEL} mb-2 p-0`}>{title}</legend>
      {compact ? (
        fileInput(false)
      ) : (
        <div className="flex items-center justify-between gap-2">
          <p className={HINT}>{hint}</p>
          <span className={HINT}>{t("wizard.photo.count", { count: files.length })}</span>
        </div>
      )}
      {note && !error && <p className={WARNING} role="status">{note}</p>}
      {error && <p className={ERROR} role="alert">{errorText(locale, error)}</p>}
      <div className={compact ? "grid grid-cols-1 gap-4 xl:grid-cols-2" : "contents"}>
      {previews.map((src, i) => (
        /* Ponsel: miniatur dan aksi sebaris, caption selebar kartu. md: caption di kanan miniatur. */
        <div key={src} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3 rounded-xl border border-[var(--bd)] bg-[var(--st)] p-4">
          <button
            type="button"
            onClick={() => setViewing(i)}
            aria-label={t("wizard.photo.zoom", { n: i + 1 })}
            title={t("wizard.photo.zoom", { n: i + 1 })}
            className="group relative h-20 w-20 cursor-zoom-in overflow-hidden rounded-xl border border-[var(--bd)] p-0 md:row-span-2 md:h-24 md:w-24"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={t("wizard.photo.preview", { n: i + 1 })} className="h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:scale-105" />
            <span aria-hidden="true" className="absolute bottom-1 right-1 flex h-6 w-6 items-center justify-center rounded-lg bg-black/60 text-white">
              <Icon name="expand" size={CONTROL_ICON} />
            </span>
          </button>
          {compact ? (
            /* Mode ringkas: miniatur sudah bisa diperbesar; hapus di kanan atas kartu. */
            <div className="flex min-w-0 items-start justify-between gap-2 self-start">
              <div className="flex min-w-0 flex-col gap-1">
                <span className={LABEL}>{t("wizard.photo.number", { n: i + 1 })}</span>
                <span className={HINT}>{formatPhotoSize(files[i]?.size ?? 0)}</span>
              </div>
              <button type="button" onClick={() => setRemoving(i)} aria-label={t("wizard.photo.remove", { n: i + 1 })} title={t("wizard.photo.remove", { n: i + 1 })} className={`${BUTTON_DANGER} w-10 shrink-0 px-0`}>
                <Icon name="trash" size={CONTROL_ICON} />
              </button>
            </div>
          ) : (
            <div className="flex min-w-0 flex-col gap-2 md:flex-row md:items-center md:justify-between">
              <span className={LABEL}>{t("wizard.photo.number", { n: i + 1 })}</span>
              <div className="flex gap-2">
                <button type="button" onClick={() => setViewing(i)} aria-label={t("wizard.photo.zoom", { n: i + 1 })} title={t("wizard.photo.zoom", { n: i + 1 })} className={BUTTON_ICON}>
                  <Icon name="zoomIn" size={CONTROL_ICON} />
                </button>
                <button type="button" onClick={() => setRemoving(i)} aria-label={t("wizard.photo.remove", { n: i + 1 })} title={t("wizard.photo.remove", { n: i + 1 })} className={BUTTON_ICON}>
                  <Icon name="trash" size={CONTROL_ICON} />
                </button>
              </div>
            </div>
          )}
          <div className="col-span-2 flex min-w-0 flex-col gap-2 md:col-span-1 md:col-start-2">
            <label className={LABEL} htmlFor={`${prefix}-photo-caption-${i}`}>{t("wizard.photo.caption")}</label>
            <input
              id={`${prefix}-photo-caption-${i}`}
              type="text"
              maxLength={MAX_PHOTO_CAPTION_LENGTH}
              autoComplete="off"
              value={captions[i] ?? ""}
              aria-required="true"
              onChange={(e) => setCaption(i, e.target.value)}
              placeholder={typeof captionPlaceholder === "function" ? captionPlaceholder(i) : captionPlaceholder}
              className={INPUT}
            />
            {renderExtra?.(i)}
          </div>
        </div>
      ))}
      </div>
      {removing !== null && (
        <ConfirmModal
          title={t("confirm.title")}
          message={t("wizard.photo.confirmMessage", { n: removing + 1 })}
          confirmLabel={t("wizard.photo.confirmYes")}
          cancelLabel={t("picker.cancel")}
          successMessage={t("wizard.photo.deleted", { n: removing + 1 })}
          onCancel={() => setRemoving(null)}
          onConfirm={() => remove(removing)}
        />
      )}
      {viewing !== null && previews[viewing] && (
        <PhotoViewer
          src={previews[viewing]}
          alt={captions[viewing]?.trim() || t("wizard.photo.preview", { n: viewing + 1 })}
          onClose={() => setViewing(null)}
        />
      )}
      {!compact && (
        <>
          <label className={`flex cursor-pointer flex-col items-center gap-1 rounded-xl border border-dashed p-4 text-center focus-within:ring-2 focus-within:ring-[var(--navontx)] ${
              drop.over ? "border-[var(--navontx)] bg-[var(--st)]" : "border-[var(--ctl)] bg-[var(--inp)]"
            }`}>
            {fileInput(false)}
            <Icon name="upload" size={20} />
            <span className={LABEL}>{t(drop.over ? "wizard.photo.drop" : "wizard.photo.add")}</span>
            <span className={HINT}>{t("wizard.photo.multiple")}</span>
            <span className={`${HINT} hidden md:block`}>{t("wizard.photo.dragHint")}</span>
          </label>
          <label className={`${BUTTON} focus-within:ring-2 focus-within:ring-[var(--navontx)] md:hidden`}>
            {fileInput(true)}
            <Icon name="camera" size={CONTROL_ICON} />
            {t("wizard.photo.camera")}
          </label>
        </>
      )}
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
