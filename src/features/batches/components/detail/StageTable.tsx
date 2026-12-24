"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { formatDay, formatNumber } from "../../../../client/i18n/format";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { Icon } from "../../../../components/shell/dashboard/icons";
import { BUTTON, BUTTON_DANGER, BUTTON_ICON, BUTTON_PRIMARY, CONTROL_ICON } from "../../../../components/ui/controls";
import PhotoThumb from "../../../../components/ui/PhotoThumb";
import { formatWibClockRange } from "../../../../shared/time/datetime.ts";
import type { useStageLifecycle } from "../../hooks/useStageLifecycle.ts";
import { decimalsFor, isFinished, stageMinutes } from "../../model/detail-view.ts";
import type { BatchDetail, GroupItem, PhotoItem } from "../../model/view-types.ts";
import { HINT, PANEL, SUBTITLE } from "../wizard/styles.ts";

export interface StageTableProps {
  batch: BatchDetail;
  group: GroupItem;
  isAdmin: boolean;
  busy: boolean;
  sessions: Pick<
    ReturnType<typeof useStageLifecycle>,
    "handleReopen" | "setConfirmDeleteSession" | "deletingSession"
  >;
}

const HEAD = "h-10 whitespace-nowrap px-2 @min-[960px]:px-3 text-sm font-bold leading-5 text-[var(--mu)]";
const CELL = "px-2 py-2 align-middle @min-[960px]:px-3";
/** Kolom Aksi menempel di kanan saat baris melebihi wadah. Di wadah sempit tidak, karena akan menutup datanya. */
const STICKY = "@min-[720px]:sticky @min-[720px]:right-0 @min-[720px]:shadow-[-1px_0_0_var(--bd)]";

/** Foto satu tahap. Tidak menutup seluruh layar; tiap miniatur bisa diperbesar. */
function StagePhotos({ title, photos, onClose }: { title: string; photos: PhotoItem[]; onClose: () => void }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      // Penampil foto di dalamnya juga `<dialog>`: hanya peristiwa milik sendiri.
      onClose={(e) => e.target === e.currentTarget && onClose()}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
      className="m-auto max-h-[80dvh] w-[calc(100vw-32px)] max-w-2xl overflow-y-auto rounded-2xl border border-[var(--menubd)] bg-[var(--menu)] p-0 text-[var(--tx)] backdrop:bg-black/60"
    >
      <div className="flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 id={titleId} className={`${SUBTITLE} min-w-0 break-words`}>{title}</h3>
          <button
            type="button"
            className={BUTTON_ICON}
            onClick={() => ref.current?.close()}
            aria-label={t("detail.viewer.close")}
            title={t("detail.viewer.close")}
          >
            <Icon name="close" size={CONTROL_ICON} />
          </button>
        </div>
        <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 md:grid-cols-3">
          {photos.map((photo) => (
            <li key={photo.url} className="flex min-w-0 flex-col gap-2">
              <PhotoThumb src={`/${photo.url}`} alt={photo.caption} className="h-32 w-full" />
              <span className={`${HINT} break-words`}>{photo.caption || "—"}</span>
            </li>
          ))}
        </ul>
      </div>
    </dialog>
  );
}

/** "Data per tahap": satu baris per tahap beserta aksinya. */
export default function StageTable({
  batch,
  group,
  isAdmin,
  busy,
  sessions,
}: StageTableProps) {
  const { t, locale } = useI18n();
  const [viewing, setViewing] = useState<string | null>(null);
  const photosOf = (sessionId: string) => batch.photos.filter((p) => p.sessionId === sessionId);
  const measure = (value: number | null, min: number) =>
    formatNumber(locale, value, value === null ? min : decimalsFor(value, min));
  const viewedIndex = group.sessions.findIndex((s) => s.sessionId === viewing);
  const viewed = group.sessions[viewedIndex];
  // Teks tombol aksi hanya saat muat; selain itu ikon saja (nama tetap di `aria-label`).
  // Tahap tidak lengkap punya dua tombol tambahan, jadi butuh tabel yang lebih lebar.
  const wideLabel = group.sessions.some((s) => s.status === "incomplete")
    ? "hidden @min-[1296px]:inline"
    : "hidden @min-[960px]:inline";

  return (
    <section className={PANEL}>
      <h3 className={SUBTITLE}>{t("detail.test.table")}</h3>
      {group.sessions.length === 0 ? (
        <p className={HINT}>{t("detail.test.empty")}</p>
      ) : (
        <div
          role="region"
          aria-label={t("detail.test.table")}
          tabIndex={0}
          className="@container relative overflow-x-auto rounded-xl border border-[var(--bd)]"
        >
          <table className="w-full border-collapse text-sm leading-5">
            <caption className="sr-only">{t("detail.test.table")}</caption>
            <thead className="bg-[var(--st)]">
              <tr className="border-b border-[var(--bd)]">
                <th scope="col" className={`${HEAD} text-left`}>{t("detail.col.stage")}</th>
                <th scope="col" className={`${HEAD} text-left`}>{t("detail.test.date")}</th>
                <th scope="col" className={`${HEAD} text-left`}>{t("detail.test.time")}</th>
                <th scope="col" className={`${HEAD} text-left`}>{t("detail.test.temp")}</th>
                <th scope="col" className={`${HEAD} text-left`}>{t("detail.test.weight")}</th>
                <th scope="col" className={`${HEAD} text-left`}>{t("detail.col.photo")}</th>
                <th scope="col" className={`${HEAD} ${STICKY} w-px bg-[var(--st)] text-left`}>{t("detail.col.action")}</th>
              </tr>
            </thead>
            <tbody>
              {group.sessions.map((s, index) => {
                const stage = { n: index + 1, code: s.timepointCode };
                const photos = photosOf(s.sessionId);
                const minutes = stageMinutes(s);
                const finished = isFinished(s.status);
                return (
                  <tr key={s.sessionId} className="border-b border-[var(--bd)] last:border-b-0">
                    <th scope="row" className={`${CELL} whitespace-nowrap text-left font-normal`}>
                      <b>{stage.n}</b> ({stage.code})
                    </th>
                    <td className={`${CELL} whitespace-nowrap`}>
                      {s.startedAtUtc ? formatDay(locale, Date.parse(s.startedAtUtc)) : "—"}
                    </td>
                    {/* Satu baris: rentang jam (durasi), lalu status bila belum selesai. */}
                    <td className={`${CELL} whitespace-nowrap`}>
                      <span className="v2-mono">
                        {s.startedAtUtc ? formatWibClockRange(s.startedAtUtc, s.endedAtUtc, "…") : "—"}
                      </span>
                      {minutes !== null && ` (${t("detail.test.minutes", { n: minutes })})`}
                      {!finished && (
                        <span
                          className="ml-2 inline-flex items-center gap-2 font-semibold text-[var(--wtx)]"
                          title={s.status === "incomplete" ? t("detail.stage.noData") : undefined}
                        >
                          <span aria-hidden="true" className="h-2 w-2 rounded-full bg-current" />
                          {t(`wizard.session.${s.status}`)}
                        </span>
                      )}
                    </td>
                    <td className={`${CELL} v2-mono text-left`} data-suhu-tahap={s.timepointCode}>
                      {measure(s.shrimpTempC, 1)}
                    </td>
                    <td className={`${CELL} v2-mono text-left`} data-berat-tahap={s.timepointCode}>
                      {measure(s.shrimpWeightG, 0)}
                    </td>
                    <td className={CELL}>
                      {photos.length === 0 ? (
                        "—"
                      ) : (
                        <button
                          type="button"
                          className={`${BUTTON} whitespace-nowrap`}
                          onClick={() => setViewing(s.sessionId)}
                          aria-label={t("detail.stage.viewPhotos", { count: photos.length, ...stage })}
                          title={t("detail.stage.showPhotos")}
                        >
                          <Icon name="camera" size={CONTROL_ICON} />
                          {t("detail.stage.photoCount", { count: photos.length })}
                        </button>
                      )}
                    </td>
                    <td className={`${CELL} ${STICKY} bg-[var(--nav)]`}>
                      <div className="flex gap-2 whitespace-nowrap">
                        {(finished || s.status === "incomplete") && (
                          <Link
                            href={`/batches/${encodeURIComponent(batch.batchId)}/sessions/${encodeURIComponent(s.sessionId)}`}
                            className={BUTTON_PRIMARY}
                            aria-label={t("detail.test.resultOf", stage)}
                            title={t("detail.stage.resultTitle")}
                          >
                            <Icon name="chart" size={CONTROL_ICON} />
                            <span className={wideLabel}>{t("detail.stage.result")}</span>
                          </Link>
                        )}
                        {s.status === "incomplete" && (
                          <a
                            href={`/api/v1/sessions/${encodeURIComponent(s.sessionId)}/export`}
                            download
                            className={BUTTON}
                            aria-label={t("detail.test.csvOf", stage)}
                          >
                            <Icon name="download" size={CONTROL_ICON} />
                            <span className={wideLabel}>{t("detail.test.csv")}</span>
                          </a>
                        )}
                        {isAdmin && !group.endedAtUtc && s.status === "incomplete" && (
                          <button
                            type="button"
                            className={BUTTON}
                            disabled={busy}
                            onClick={() => void sessions.handleReopen(s)}
                            aria-label={t("detail.test.reopenOf", stage)}
                            title={t("detail.stage.redoTitle")}
                          >
                            <Icon name="refresh" size={CONTROL_ICON} />
                            <span className={wideLabel}>{t("detail.test.reopen")}</span>
                          </button>
                        )}
                        {isAdmin && (
                          <>
                            <Link
                              href={`/batches/${encodeURIComponent(batch.batchId)}/sessions/${encodeURIComponent(s.sessionId)}/edit`}
                              className={BUTTON}
                              aria-label={t("detail.stage.edit", stage)}
                              title={t("detail.stage.editTitle")}
                            >
                              <Icon name="pencil" size={CONTROL_ICON} />
                              <span className={wideLabel}>{t("detail.test.edit")}</span>
                            </Link>
                            <button
                              type="button"
                              className={BUTTON_DANGER}
                              disabled={busy || sessions.deletingSession}
                              onClick={() =>
                                sessions.setConfirmDeleteSession({
                                  sessionId: s.sessionId,
                                  timepointCode: s.timepointCode,
                                  tahap: stage.n,
                                })
                              }
                              aria-label={t("detail.stage.delete", stage)}
                              title={t("detail.stage.deleteTitle")}
                            >
                              <Icon name="trash" size={CONTROL_ICON} />
                              <span className={wideLabel}>{t("detail.test.delete")}</span>
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {viewed && (
        <StagePhotos
          title={t("detail.stage.photosTitle", { group: group.groupId, n: viewedIndex + 1, code: viewed.timepointCode })}
          photos={photosOf(viewed.sessionId)}
          onClose={() => setViewing(null)}
        />
      )}
    </section>
  );
}
