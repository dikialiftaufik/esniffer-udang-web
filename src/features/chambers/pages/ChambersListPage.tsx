"use client";

import { AnimatePresence } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useI18n } from "../../../client/i18n/I18nProvider";
import { Icon } from "../../../components/shell/dashboard/icons";
import PageHeader from "../../../components/shell/dashboard/PageHeader";
import ConfirmModal from "../../../components/ui/ConfirmModal";
import {
  BUTTON,
  BUTTON_ACTION,
  CONTROL_ICON,
  LINK_BACK,
} from "../../../components/ui/controls";
import {
  FORM_CARD,
  SECTION_SUBTITLE,
  SECTION_TITLE,
  STATE_BOX,
} from "../../../components/ui/form-styles";
import { PageMotion } from "../../../components/ui/MotionPrimitives";
import SuccessNotice, {
  useSuccessNotice,
} from "../../../components/ui/SuccessNotice";
import { useAuth } from "../../auth/client/AuthProvider";
import {
  countChambersByStatus,
  filterChambersByStatus,
  notifyChambersChanged,
  type ChamberListStatus,
  type ChamberSummaryItem,
} from "../client/chamber-management";
import ChamberCard from "../components/manage/ChamberCard";
import ChamberListTabs from "../components/manage/ChamberListTabs";
import { useChambersList } from "../hooks/useChambersList";

/**
 * Halaman daftar Ruang Deteksi (`/chambers`): penyaring status (Semua,
 * Terhubung, Terputus), grid kartu ruang deteksi, aksi hapus berkonfirmasi,
 * dan pemulihan ruang deteksi arsip (ADMIN).
 */
export default function ChambersListPage() {
  const { t } = useI18n();
  const router = useRouter();
  const { user, isLoading: authLoading, apiFetch } = useAuth();
  const { items, archived, isLoading, error, reload } = useChambersList();
  const notice = useSuccessNotice();

  const [status, setStatus] = useState<ChamberListStatus>("all");
  const [deleteTarget, setDeleteTarget] = useState<ChamberSummaryItem | null>(
    null,
  );
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !user) router.replace("/login");
  }, [authLoading, user, router]);

  if (authLoading || !user) {
    return (
      <div role="status" className={STATE_BOX}>
        {t("chambers.loading")}
      </div>
    );
  }

  const isAdmin = user.role === "ADMIN";
  const counts = isLoading && items.length === 0 ? null : countChambersByStatus(items);
  const visible = filterChambersByStatus(items, status);

  const handleConfirmDelete = async (): Promise<boolean> => {
    if (!deleteTarget) return false;
    setDeleteError(null);
    try {
      const res = await apiFetch(
        `/api/v1/chambers/${encodeURIComponent(deleteTarget.code)}`,
        { method: "DELETE" },
      );
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setDeleteError(
          json?.error?.message ??
            t("page.deleteFailed", { status: res.status }),
        );
        return false;
      }
      notifyChambersChanged();
      reload();
      return true;
    } catch {
      setDeleteError(t("page.deleteUnexpected"));
      return false;
    }
  };

  const handleRestore = async (chamber: ChamberSummaryItem) => {
    setRestoringId(chamber.id);
    try {
      const res = await apiFetch(
        `/api/v1/chambers/${encodeURIComponent(chamber.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isActive: true }),
        },
      );
      if (res.ok) {
        notifyChambersChanged();
        reload();
        notice.notify(t("chambers.restored", { name: chamber.name }));
      }
    } finally {
      setRestoringId(null);
    }
  };

  let body;
  if (error) {
    body = (
      <div role="alert" className={`${STATE_BOX} text-[var(--danger)]`}>
        <Icon name="alert" size={24} />
        <span className="font-semibold">{t(error)}</span>
        <button type="button" onClick={reload} className={BUTTON}>
          <Icon name="refresh" size={CONTROL_ICON} />
          {t("nav.retry")}
        </button>
      </div>
    );
  } else if (isLoading && items.length === 0) {
    body = (
      <div role="status" className={STATE_BOX}>
        {t("chambers.loading")}
      </div>
    );
  } else if (visible.length === 0) {
    body = (
      <div role="status" className={STATE_BOX}>
        <Icon name="info" size={24} />
        <p className="m-0">
          {t(status === "all" ? "chambers.empty" : "chambers.emptyFiltered")}
        </p>
        {status !== "all" ? (
          <button
            type="button"
            onClick={() => setStatus("all")}
            className={BUTTON}
          >
            {t("chambers.showAll")}
          </button>
        ) : (
          isAdmin && (
            <Link href="/chambers/new" className={BUTTON_ACTION}>
              <Icon name="plus" size={CONTROL_ICON} />
              {t("chambers.add")}
            </Link>
          )
        )}
      </div>
    );
  } else {
    body = (
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <AnimatePresence mode="popLayout">
          {visible.map((item, idx) => (
            <ChamberCard
              key={item.id}
              item={item}
              index={idx}
              isAdmin={isAdmin}
              onDelete={(target) => {
                setDeleteError(null);
                setDeleteTarget(target);
              }}
            />
          ))}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <PageMotion className="flex flex-col gap-3">
      <PageHeader
        title={t("chambers.title")}
        subtitle={t("chambers.subtitle")}
        back={
          <Link href="/" className={LINK_BACK}>
            <Icon name="arrowLeft" size={CONTROL_ICON} />
            {t("chambers.backToDashboard")}
          </Link>
        }
        action={
          isAdmin && (
            <Link href="/chambers/new" className={BUTTON_ACTION}>
              <Icon name="plus" size={CONTROL_ICON} />
              {t("chambers.add")}
            </Link>
          )
        }
      />

      <ChamberListTabs status={status} counts={counts} onChange={setStatus} />

      {body}

      {isAdmin && archived.length > 0 && (
        <section className={`${FORM_CARD} mt-2`}>
          <div className="flex flex-col gap-1">
            <h2 className={SECTION_TITLE}>{t("chambers.archivedTitle")}</h2>
            <p className={SECTION_SUBTITLE}>{t("chambers.archivedSubtitle")}</p>
          </div>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {archived.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--bd)] bg-[var(--st)] px-4 py-3"
              >
                <div className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-semibold leading-5 text-[var(--tx)]">
                    {item.name}
                  </span>
                  <span className="v2-mono text-xs leading-4 text-[var(--mu)]">
                    {item.code}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={restoringId === item.id}
                  onClick={() => void handleRestore(item)}
                  className={BUTTON}
                >
                  <Icon name="refresh" size={CONTROL_ICON} />
                  {restoringId === item.id
                    ? t("chambers.restoring")
                    : t("chambers.restore")}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {deleteTarget && (
        <ConfirmModal
          title={t("page.deleteTitle", { chamber: deleteTarget.name })}
          message={t("page.deleteMessage", { chamber: deleteTarget.name })}
          confirmLabel={t("chambers.delete")}
          cancelLabel={t("page.deleteCancel")}
          successMessage={t("chambers.deletedSuccess", {
            name: deleteTarget.name,
          })}
          error={deleteError}
          onConfirm={handleConfirmDelete}
          onCancel={() => {
            setDeleteTarget(null);
            setDeleteError(null);
          }}
        />
      )}

      <SuccessNotice
        message={notice.message}
        onDismiss={notice.dismiss}
        dismissLabel={t("common.close")}
      />
    </PageMotion>
  );
}
