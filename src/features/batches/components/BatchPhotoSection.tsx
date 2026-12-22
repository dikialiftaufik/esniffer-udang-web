"use client";

import { useI18n } from "../../../client/i18n/I18nProvider";
import type { useBatchPhotos } from "../hooks/useBatchPhotos.ts";

import {
  MAX_PHOTO_CAPTION_LENGTH,
  PHOTO_WARN_BYTES,
  formatPhotoSize,
  isPhotoOversize,
} from "../../../shared/dataset/dataset.ts";
import type { BatchDetail } from "../model/view-types.ts";
import { btnPrimary, cardCls } from "./detail-presentation.tsx";
import {
  CAPTION_PLACEHOLDER,
  CaptionGuide,
  PhotoSourcePicker,
} from "./PhotoUploadControls";
interface Props {
  batch: BatchDetail;
  isAdmin: boolean;
  locked: boolean;
  busy: boolean;
  photos: Pick<
    ReturnType<typeof useBatchPhotos>,
    | "captionEdits"
    | "setCaptionEdits"
    | "handleSaveCaption"
    | "savingCaption"
    | "setConfirmPhoto"
    | "handlePhotoSelect"
    | "handleUpload"
    | "photoReadyCount"
    | "files"
    | "filePreviews"
    | "fileCaptions"
    | "setFileCaptions"
    | "removePhoto"
  >;
}

export default function BatchPhotoSection({
  batch,
  isAdmin,
  locked,
  busy,
  photos,
}: Props) {
  const {
    captionEdits,
    setCaptionEdits,
    handleSaveCaption,
    savingCaption,
    setConfirmPhoto,
    handlePhotoSelect,
    handleUpload,
    photoReadyCount,
    files,
    filePreviews,
    fileCaptions,
    setFileCaptions,
    removePhoto,
  } = photos;
  const { t } = useI18n();

  return (
    <>
      <div className={cardCls}>
        <h3 className="text-sm font-mono font-bold text-white tracking-widest">
          {t("detail.photos.title", { count: batch.photos.length })}
        </h3>
        {isAdmin && !locked && <CaptionGuide />}
        {batch.photos.length > 0 && (
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
            {batch.photos.map((p, i) => (
              <div key={p.url} className="relative space-y-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/${p.url}`}
                  alt={p.caption || t("detail.photos.alt", { n: i + 1 })}
                  className="w-full h-20 object-cover rounded-lg border border-white/10"
                />
                {p.groupId ? (
                  <span
                    aria-label={t("detail.photos.group", { code: p.groupId.slice(-2) })}
                    className="absolute top-1 left-1 z-10 px-1.5 py-0.5 rounded-md bg-cyan-500/30 border border-cyan-300/40 text-cyan-100 text-[9px] font-mono font-bold"
                  >
                    {p.groupId.slice(-2)}
                  </span>
                ) : null}
                {isAdmin && !locked ? (
                  <div className="flex gap-1">
                    <input
                      type="text"
                      maxLength={MAX_PHOTO_CAPTION_LENGTH}
                      autoComplete="off"
                      value={captionEdits[p.url] ?? p.caption}
                      aria-required="true"
                      aria-label={t("detail.photos.captionOf", { n: i + 1 })}
                      onChange={(e) =>
                        setCaptionEdits((prev) => ({
                          ...prev,
                          [p.url]: e.target.value,
                        }))
                      }
                      placeholder={CAPTION_PLACEHOLDER}
                      className="w-full text-[11px] font-mono px-2 py-1 rounded-lg bg-black/25 border border-white/10 text-white/80 placeholder:text-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200"
                    />
                    {captionEdits[p.url] !== undefined &&
                      captionEdits[p.url] !== p.caption && (
                        <button
                          type="button"
                          onClick={() => void handleSaveCaption(p.url)}
                          disabled={busy || savingCaption === p.url}
                          className="shrink-0 px-2 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 text-[11px] font-mono font-bold disabled:opacity-50"
                        >
                          {savingCaption === p.url ? "…" : "OK"}
                        </button>
                      )}
                  </div>
                ) : (
                  p.caption !== "" && (
                    <p className="text-[10px] font-mono text-white/60 leading-tight">
                      {p.caption}
                    </p>
                  )
                )}
                {isAdmin && !locked && (
                  <button
                    onClick={() =>
                      setConfirmPhoto({
                        photoUrl: p.url,
                        message: t("detail.photos.deleteMessage", { n: i + 1 }),
                      })
                    }
                    disabled={busy}
                    aria-label={t("detail.photos.delete", { n: i + 1 })}
                    title={t("detail.photos.delete", { n: i + 1 })}
                    className="absolute top-1 right-1 w-8 h-8 rounded-full bg-black/60 hover:bg-rose-500/80 border border-white/20 text-white text-xs font-bold leading-none flex items-center justify-center transition-colors disabled:opacity-50"
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
        {isAdmin && !locked && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <PhotoSourcePicker id="batch-photo" onFiles={handlePhotoSelect} />
              <button
                onClick={() => void handleUpload()}
                disabled={busy || photoReadyCount === 0}
                className={btnPrimary}
              >
                {t("detail.photos.uploadAll")}
                {photoReadyCount > 0 ? ` (${photoReadyCount})` : ""}
              </button>
            </div>
            {files.length > 0 && (
              <>
                <p
                  className="text-[11px] font-mono text-white/55"
                  role="status"
                >
                  {t("detail.photos.listed", { count: files.length, ready: photoReadyCount })}
                  {files.length > photoReadyCount
                    ? ` · ${t("detail.photos.waiting", { count: files.length - photoReadyCount })}`
                    : ""}
                  . {t("detail.photos.appended")}
                </p>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {filePreviews.map((src, i) => {
                    const size = files[i]?.size ?? 0;
                    const oversize = isPhotoOversize(size);
                    return (
                      <div key={src} className="relative space-y-1">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={src}
                          alt={t("detail.photos.preview", { n: i + 1 })}
                          className="w-full h-20 object-cover rounded-lg border border-white/10"
                        />
                        {/* Ukuran selalu tampil: >5 MB memicu peringatan, bukan penolakan. */}
                        <p
                          className={`text-[10px] font-mono ${oversize ? "text-amber-300" : "text-white/40"}`}
                          role={oversize ? "status" : undefined}
                        >
                          {formatPhotoSize(size)}
                          {oversize
                            ? ` · ${t("detail.photos.large", { size: formatPhotoSize(PHOTO_WARN_BYTES) })}`
                            : ""}
                        </p>
                        <label
                          className="flex items-center gap-1 text-[11px] font-mono font-semibold text-white/85"
                          htmlFor={`upload-caption-${i}`}
                        >
                          {t("detail.photos.caption")}{" "}
                          <span aria-hidden="true" className="text-rose-400">
                            *
                          </span>
                        </label>
                        <input
                          id={`upload-caption-${i}`}
                          name={`upload-caption-${i}`}
                          type="text"
                          maxLength={MAX_PHOTO_CAPTION_LENGTH}
                          autoComplete="off"
                          value={fileCaptions[i] ?? ""}
                          aria-required="true"
                          onChange={(e) =>
                            setFileCaptions((prev) =>
                              prev.map((c, j) =>
                                j === i ? e.target.value : c,
                              ),
                            )
                          }
                          placeholder={CAPTION_PLACEHOLDER}
                          className="w-full text-[11px] font-mono px-2 py-1 rounded-lg bg-black/25 border border-white/10 text-white/80 placeholder:text-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200"
                        />
                        <button
                          type="button"
                          onClick={() => void handleUpload(i)}
                          disabled={
                            busy || (fileCaptions[i] ?? "").trim() === ""
                          }
                          aria-label={t("detail.photos.uploadNow", { n: i + 1 })}
                          title={t("detail.photos.uploadOne")}
                          className="w-full px-2 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-200 text-[11px] font-mono font-bold transition-colors disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
                        >
                          {t("detail.photos.upload")}
                        </button>
                        <button
                          type="button"
                          onClick={() => removePhoto(i)}
                          aria-label={t("detail.photos.unpick", { n: i + 1 })}
                          className="absolute -top-2 -right-2 w-8 h-8 rounded-full bg-rose-500/90 text-white text-[12px] font-bold leading-none flex items-center justify-center hover:bg-rose-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-200"
                        >
                          ×
                        </button>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </>
  );
}
