"use client";

import { useState } from "react";
import { useI18n } from "../../../client/i18n/I18nProvider";
import { errorText } from "../../../client/i18n/error-text.ts";
import BatchMetadataSection from "../components/BatchMetadataSection.tsx";

import ConfirmModal from "../../../components/ui/ConfirmModal";
import SuccessModal from "../../../components/ui/SuccessModal";
import SuccessNotice from "../../../components/ui/SuccessNotice";
import BatchGroupsSection from "../components/BatchGroupsSection.tsx";
import BatchPhotoSection from "../components/BatchPhotoSection.tsx";
import BatchQualityPanel from "../components/BatchQualityPanel";
import EndTestingDialog from "../components/EndTestingDialog";
import {
  EM_DASH,
  btnAksi,
  btnPrimary,
  num,
} from "../components/detail-presentation.tsx";
import SessionEditorModal from "../components/SessionEditorModal.tsx";
import SessionResultModal from "../components/SessionResultModal";
import {
  observationRowCount,
  shrimpCountWarning,
} from "../model/batch-wizard.ts";

import { useBatchDetail } from "../hooks/useBatchDetail.ts";

export default function BatchDetailPage() {
  const { t, locale, setLocale } = useI18n();
  const {
    batchId,
    user,
    isLoading,
    apiFetch,
    batch,
    loading,
    error,
    busy,
    coldChamberDraft,
    setColdChamberDraft,
    savingColdChamber,
    coldChamberErrors,
    setColdChamberErrors,
    chambers,
    refreshKey,
    notice,
    dismiss,
    handleSaveColdChamber,
    deviceForChamber,
    chamberName,
    deviceLabel,
    handleLock,
    calibration,
    photos,
    sessions,
    ending,
  } = useBatchDetail();
  const [confirmLock, setConfirmLock] = useState(false);

  if (isLoading || !user) {
    return (
      <div className="flex justify-center py-16">
        <div className="w-8 h-8 rounded-full border-2 border-white/20 border-t-cyan-400 animate-spin" />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <div className="w-8 h-8 rounded-full border-2 border-white/20 border-t-cyan-400 animate-spin" />
      </div>
    );
  }

  if (error && !batch) {
    return (
      <div
        role="alert"
        className="p-4 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs font-mono"
      >
        {errorText(locale, error)}
      </div>
    );
  }

  if (!batch) {
    return null;
  }

  const isAdmin = user.role === "ADMIN";

  const locked = !!batch.lockedAt;

  // Peringatan acuan untuk tampilan baca: angka tetap ditampilkan apa adanya,
  // penanda hanya memberi tahu bahwa nilainya menyimpang dari protokol.
  const sampleCountValues = [
    ...new Set(batch.sampleGroups.map((g) => g.sampleShrimpCount)),
  ];

  const sampleCountWarning =
    sampleCountValues
      .map((count) => shrimpCountWarning(count))
      .find((message): message is string => Boolean(message)) ?? null;

  // Satu angka bila kedua grup sama, rincian per grup bila berbeda (perilaku lama).
  const sampleCountText =
    batch.sampleGroups.length === 0
      ? EM_DASH
      : sampleCountValues.length === 1
        ? num(sampleCountValues[0], "", locale)
        : batch.sampleGroups
            .map(
              (g) =>
                `${t(g.storageCondition === "cold" ? "detail.short.cold" : "detail.short.room")}: ${g.sampleShrimpCount}`,
            )
            .join("; ");

  // Modal tahap: jumlah udang per sesi milik grup menentukan panjang baris
  // suhu per ekor. Mode edit tetap satu baris karena sesi hanya menyimpan
  // satu angka rata-rata yang bisa dikoreksi langsung.
  const modalGroup = sessions.sessionModal
    ? sessions.modalGroupOf(sessions.sessionModal.groupId)
    : null;

  const modalTempRows = !sessions.sessionModal
    ? 0
    : sessions.sessionModal.mode === "edit"
      ? 1
      : observationRowCount(modalGroup?.sampleShrimpCount ?? 0);

  return (
    // `w-full` wajib: `mx-auto` (margin otomatis) mematikan stretch flex, sehingga
    // tanpa lebar pasti kontainer ini mengikuti konten terlebarnya (tabel riwayat
    // sesi min-w-[620px]) dan seluruh halaman melebar melewati viewport ponsel.
    <div className="w-full space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl md:text-2xl font-mono font-black text-white tracking-widest">
            {batch.batchId}
          </h2>
          <p className="text-xs font-mono text-white/60 mt-1">
            {batch.marketSource} • {t("detail.count", { count: batch.shrimpCount })} •{" "}
            {batch.totalWeightG ?? "--"} g • {batch.shrimpLengthCm ?? "--"} cm
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setLocale(locale === "id" ? "en" : "id")}
            lang={locale === "id" ? "en" : "id"}
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-white/80 text-xs font-mono font-bold"
          >
            {locale === "id" ? "English" : "Bahasa Indonesia"}
          </button>
          <a
            href={`/api/v1/batches/${encodeURIComponent(batch.batchId)}/export?format=metadata`}
            download
            className="px-4 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 text-xs font-mono font-bold tracking-wider transition-all"
          >
            {t("detail.exportMeta")}
          </a>
          <a
            href={`/api/v1/batches/${encodeURIComponent(batch.batchId)}/export`}
            download
            className="px-4 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-200 text-xs font-mono font-bold tracking-wider transition-all"
          >
            {t("detail.exportCsv")}
          </a>
          {locked ? (
            <span className="text-[10px] font-mono px-2 py-1 rounded border uppercase bg-white/10 text-white/60 border-white/20">
              {t("detail.locked")}
            </span>
          ) : (
            <span className="text-[10px] font-mono px-2 py-1 rounded border uppercase bg-emerald-500/20 text-emerald-300 border-emerald-500/30">
              {t("detail.open")}
            </span>
          )}
          {isAdmin && !locked && batch.sampleGroups.some((g) => !g.endedAtUtc) && (
            <button type="button" onClick={ending.show} disabled={busy} className={btnPrimary}>
              {t("detail.end.title")}
            </button>
          )}
          {isAdmin && !locked && (
            <button
              onClick={() => setConfirmLock(true)}
              disabled={busy}
              className={btnPrimary}
            >
              {t("detail.lock")}
            </button>
          )}
        </div>
      </div>

      {ending.open && (
        <EndTestingDialog
          groups={batch.sampleGroups}
          busy={ending.busy}
          error={ending.error}
          onConfirm={(scope) => void ending.confirm(scope)}
          onCancel={ending.cancel}
        />
      )}

      {ending.done && <SuccessModal message={t("detail.end.done")} onClose={ending.dismissDone} />}

      {confirmLock && (
        <ConfirmModal
          title={t("detail.lockConfirm.title")}
          message={t("detail.lockConfirm.message", { id: batch.batchId })}
          confirmLabel={t("detail.lock")}
          confirmIcon="lock"
          cancelLabel={t("detail.cancel")}
          successMessage={t("detail.lockConfirm.done", { id: batch.batchId })}
          error={error && errorText(locale, error)}
          onConfirm={handleLock}
          onCancel={() => setConfirmLock(false)}
        />
      )}

      {photos.confirmPhoto && (
        <ConfirmModal
          title={t("confirm.title")}
          message={photos.confirmPhoto.message}
          confirmLabel={t("detail.yesDelete")}
          cancelLabel={t("detail.cancel")}
          successMessage={t("detail.photoDelete.done")}
          error={error && errorText(locale, error)}
          onConfirm={() => photos.handleDeletePhoto(photos.confirmPhoto!.photoUrl)}
          onCancel={() => photos.setConfirmPhoto(null)}
        />
      )}

      {error && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs font-mono"
        >
          {errorText(locale, error)}
        </div>
      )}

      <SuccessNotice
        message={notice && errorText(locale, notice)}
        onDismiss={dismiss}
        dismissLabel={t("detail.dismiss")}
      />

      <BatchMetadataSection
        {...{ isAdmin, batch, sampleCountWarning, sampleCountText }}
      />

      <BatchQualityPanel
        key={refreshKey}
        batchId={batchId}
        apiFetch={apiFetch}
      />

      <BatchPhotoSection
        {...{
          batch,
          isAdmin,
          locked,
          busy,
          photos,
        }}
      />

      <BatchGroupsSection
        {...{
          batch,
          chamberName,
          isAdmin,
          locked,
          coldChamberDraft,
          savingColdChamber,
          setColdChamberDraft,
          setColdChamberErrors,
          chambers,
          handleSaveColdChamber,
          coldChamberErrors,
          deviceLabel,
          setPhotoViewer: photos.setPhotoViewer,
          busy,
          deviceForChamber,
          sessions,
          calibration,
        }}
      />
      {/* Modal form tahap: data observasi sebelum sesi dibuat, atau koreksi
          data tahap lewat ikon pensil di tabel riwayat. Judul dinamis: nomor
          tahap = posisi timepoint di jadwal grup (H0→Tahap 1, H6 SR→Tahap 2,
          H12 SD→Tahap 2, dst.). */}
      <SessionEditorModal
        {...{
          modalGroup,
          chambers,
          deviceForChamber,
          chamberName,
          apiFetch,
          modalTempRows,
          session: sessions,
        }}
      />
      {/* Penampil foto tahap: gambar + caption per sesi, dari kolom Foto tabel. */}
      {photos.photoViewer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
          onClick={() => photos.setPhotoViewer(null)}
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="photo-viewer-title"
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "linear-gradient(180deg, #24407f 0%, #16295c 100%)",
            }}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-white/15 p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <h3
                id="photo-viewer-title"
                className="text-base font-mono font-bold text-white"
              >
                {photos.photoViewer.title}
              </h3>
              <button
                type="button"
                onClick={() => photos.setPhotoViewer(null)}
                aria-label={t("detail.viewer.close")}
                className={btnAksi}
              >
                ×
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {photos.photoViewer.items.map((item) => (
                <figure key={item.url} className="space-y-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/${item.url}`}
                    alt={item.caption}
                    className="w-full h-48 object-cover rounded-xl border border-white/15"
                  />
                  <figcaption className="text-[11px] font-mono text-white/70">
                    {item.index}. {item.caption}
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal Hasil Pengujian Sensor (Grafik MQ & DHT-22) */}
      {sessions.resultModalSessionId && (
        <SessionResultModal
          key={sessions.resultModalSessionId}
          sessionId={sessions.resultModalSessionId}
          isOpen={!!sessions.resultModalSessionId}
          onClose={() => sessions.setResultModalSessionId(null)}
        />
      )}

      {/* Dialog Konfirmasi Hapus Tahap Pengujian */}
      {sessions.confirmDeleteSession && (
        <ConfirmModal
          title={t("detail.stageDelete.title", { tahap: sessions.confirmDeleteSession.tahap, code: sessions.confirmDeleteSession.timepointCode })}
          message={t("detail.stageDelete.message", { code: sessions.confirmDeleteSession.timepointCode })}
          confirmLabel={t("detail.stageDelete.confirm")}
          cancelLabel={t("detail.cancel")}
          successMessage={t("detail.stageDelete.done", { code: sessions.confirmDeleteSession.timepointCode })}
          error={error && errorText(locale, error)}
          onConfirm={() => sessions.handleDeleteSession(sessions.confirmDeleteSession!.sessionId)}
          onCancel={() => sessions.setConfirmDeleteSession(null)}
        />
      )}
    </div>
  );
}
