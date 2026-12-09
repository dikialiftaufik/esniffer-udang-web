"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { Icon } from "../../../../components/shell/dashboard/icons";
import ConfirmDialog from "../../../../components/ui/ConfirmDialog";
import { useAuth } from "../../../auth/client/AuthProvider";

export interface DashboardHeadProps {
  /** ID/kode chamber untuk permintaan hapus. */
  chamberId: string;
  chamberName: string;
  /** Perangkat terpasang; null bila chamber belum punya. */
  deviceName: string | null;
  /** Data /latest sudah masuk; sebelum itu subjudul belum bisa dipastikan. */
  isLoaded: boolean;
}

const ACTION =
  "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] border border-current px-3.5 text-sm font-semibold no-underline";

/** Judul halaman, subjudul chamber + perangkat, "Semua chamber", dan Hapus chamber (ADMIN). */
export default function DashboardHead({
  chamberId,
  chamberName,
  deviceName,
  isLoaded,
}: DashboardHeadProps) {
  const { t } = useI18n();
  const router = useRouter();
  const { apiFetch, user } = useAuth();
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleDeleteChamber = async () => {
    setIsDeleting(true);
    setDeleteError(null);
    try {
      const res = await apiFetch(`/api/v1/chambers/${encodeURIComponent(chamberId)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        throw new Error(
          errJson?.error?.message || t("page.deleteFailed", { status: res.status }),
        );
      }
      setIsDeleteDialogOpen(false);
      router.replace("/");
      router.refresh();
    } catch (err: unknown) {
      setDeleteError(err instanceof Error ? err.message : t("page.deleteUnexpected"));
    } finally {
      setIsDeleting(false);
    }
  };

  const subtitle = !isLoaded
    ? "—"
    : deviceName
      ? t("page.subtitle", { chamber: chamberName, device: deviceName })
      : `${chamberName} · ${t("page.noDevice")}`;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="m-0 text-[28px] font-bold text-[var(--tx)]">{t("page.title")}</h1>
          <p className="mt-1 text-sm text-[var(--mu)]">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/"
            className={`${ACTION} border-[var(--mu)] text-[var(--tx)] hover:bg-[var(--hov)]`}
          >
            <Icon name="grid" size={18} />
            <span>{t("page.allChambers")}</span>
          </Link>
          {user?.role === "ADMIN" && (
            <button
              type="button"
              onClick={() => {
                setDeleteError(null);
                setIsDeleteDialogOpen(true);
              }}
              className={`${ACTION} border-[var(--danger)] text-[var(--danger)] hover:bg-[var(--dangerbg)]`}
            >
              <Icon name="trash" size={18} />
              <span>{t("page.deleteChamber")}</span>
            </button>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={isDeleteDialogOpen}
        title={t("page.deleteTitle", { chamber: chamberName })}
        message={t("page.deleteMessage", { chamber: chamberName })}
        confirmLabel={t("page.deleteConfirm")}
        cancelLabel={t("page.deleteCancel")}
        tone="danger"
        busy={isDeleting}
        error={deleteError}
        onCancel={() => {
          if (!isDeleting) {
            setIsDeleteDialogOpen(false);
            setDeleteError(null);
          }
        }}
        onConfirm={handleDeleteChamber}
      />
    </>
  );
}
