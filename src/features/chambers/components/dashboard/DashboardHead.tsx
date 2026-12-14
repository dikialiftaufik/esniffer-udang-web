"use client";

import Link from "next/link";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { Icon } from "../../../../components/shell/dashboard/icons";
import { BUTTON, CONTROL_ICON } from "../../../../components/ui/controls";

export interface DashboardHeadProps {
  /** Nama tampil chamber (sudah diterjemahkan). */
  chamberName: string;
  /** Perangkat terpasang; null bila chamber belum punya. */
  deviceName: string | null;
  /** Data /latest sudah masuk; sebelum itu subjudul belum bisa dipastikan. */
  isLoaded: boolean;
}

/** Judul halaman, subjudul chamber (atau tanda belum ada perangkat), dan tautan "Semua chamber". */
export default function DashboardHead({ chamberName, deviceName, isLoaded }: DashboardHeadProps) {
  const { t } = useI18n();

  const subtitle = !isLoaded
    ? "—"
    : deviceName
      ? t("page.subtitle", { chamber: chamberName })
      : `${chamberName} · ${t("page.noDevice")}`;

  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
        <h1 className="m-0 text-2xl font-bold leading-8 text-[var(--tx)]">{t("page.title")}</h1>
        <p className="m-0 text-sm leading-5 text-[var(--mu)]">{subtitle}</p>
      </div>
      <Link
        href="/"
        className={BUTTON}
      >
        <Icon name="grid" size={CONTROL_ICON} />
        <span>{t("page.allChambers")}</span>
      </Link>
    </div>
  );
}
