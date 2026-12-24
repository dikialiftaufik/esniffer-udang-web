"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useI18n } from "../../../client/i18n/I18nProvider";
import { errorText } from "../../../client/i18n/error-text.ts";

import ConfirmModal from "../../../components/ui/ConfirmModal";
import SuccessModal from "../../../components/ui/SuccessModal";
import SuccessNotice from "../../../components/ui/SuccessNotice";
import EndTestingDialog from "../components/EndTestingDialog";
import DetailHeader from "../components/detail/DetailHeader";
import DetailTabs from "../components/detail/DetailTabs";
import PhotoTab from "../components/detail/PhotoTab";
import SummaryTab from "../components/detail/SummaryTab";
import TestTab from "../components/detail/TestTab";
import { parseTab, type DetailTab } from "../model/detail-view.ts";
import { Icon } from "../../../components/shell/dashboard/icons";
import { BUTTON, CONTROL_ICON, LINK_BACK } from "../../../components/ui/controls";

import { useBatchDetail } from "../hooks/useBatchDetail.ts";

const MESSAGE_BOX =
  "flex min-h-40 flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-[var(--bd)] p-4 text-center text-sm leading-5 text-[var(--mu)]";

const END_DONE_KEY = {
  room: "detail.end.roomDone",
  cold: "detail.end.coldDone",
  all: "detail.end.bothDone",
} as const;

export default function BatchDetailPage() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const tab = parseTab(useSearchParams().get("tab"));
  const setTab = (next: DetailTab) =>
    router.replace(next === "ringkasan" ? pathname : `${pathname}?tab=${next}`, { scroll: false });
  const {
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
    reload,
    notice,
    dismiss,
    handleSaveColdChamber,
    deviceForChamber,
    chamberName,
    calibration,
    photos,
    sessions,
    ending,
  } = useBatchDetail();
  if (isLoading || !user || loading) {
    return (
      <p role="status" className={MESSAGE_BOX}>
        {t("detail.loading")}
      </p>
    );
  }

  if (!batch) {
    if (!error) return null;
    return (
      <div className="flex flex-col gap-3">
        <Link href="/batches" className={LINK_BACK}>
          <Icon name="arrowLeft" size={CONTROL_ICON} />
          {t("detail.back")}
        </Link>
        <div role="alert" className={`${MESSAGE_BOX} text-[var(--danger)]`}>
          <Icon name="alert" size={24} />
          <span className="font-semibold">{errorText(locale, error)}</span>
          <button type="button" onClick={reload} className={BUTTON}>
            {t("nav.retry")}
          </button>
        </div>
      </div>
    );
  }

  const isAdmin = user.role === "ADMIN";

  // Tab suhu hanya menampilkan grup kondisi penyimpanannya.
  const tabGroups = batch.sampleGroups.filter(
    (g) => (g.storageCondition === "cold") === (tab === "sd"),
  );

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <DetailHeader
        batch={batch}
        isAdmin={isAdmin}
        busy={busy}
        onEndTesting={ending.show}
      />
      <DetailTabs tab={tab} photoCount={batch.photos.length} onChange={setTab} />

      {ending.open && (
        <EndTestingDialog
          groups={batch.sampleGroups}
          busy={ending.busy}
          error={ending.error}
          onConfirm={(scope) => void ending.confirm(scope)}
          onCancel={ending.cancel}
        />
      )}

      {ending.done && (
        <SuccessModal message={t(END_DONE_KEY[ending.done])} onClose={ending.dismissDone} />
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
          className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--danger)] bg-[var(--dangerbg)] p-2 text-sm leading-5 text-[var(--danger)]"
        >
          <Icon name="alert" size={CONTROL_ICON} />
          <span className="min-w-0 flex-1">{errorText(locale, error)}</span>
          <button type="button" onClick={reload} className={BUTTON}>
            {t("nav.retry")}
          </button>
        </div>
      )}

      <SuccessNotice
        message={notice && errorText(locale, notice)}
        onDismiss={dismiss}
        dismissLabel={t("detail.dismiss")}
      />

      {tab === "ringkasan" && <SummaryTab batch={batch} isAdmin={isAdmin} apiFetch={apiFetch} />}

      {tab === "foto" && (
        <PhotoTab batch={batch} isAdmin={isAdmin} busy={busy} photos={photos} />
      )}

      {(tab === "sr" || tab === "sd") &&
        (tabGroups.length === 0 ? (
          <p role="status" className={MESSAGE_BOX}>
            {t("detail.tabs.noGroup")}
          </p>
        ) : (
          <TestTab
            key={tab}
            {...{
              batch,
              groups: tabGroups,
              isAdmin,
              busy,
              apiFetch,
              refreshKey,
              chambers,
              chamberName,
              deviceForChamber,
              coldChamberDraft,
              setColdChamberDraft,
              setColdChamberErrors,
              savingColdChamber,
              coldChamberErrors,
              handleSaveColdChamber,
              sessions,
              calibration,
            }}
          />
        ))}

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
