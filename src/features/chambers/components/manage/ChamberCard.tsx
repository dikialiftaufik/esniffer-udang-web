"use client";

import Link from "next/link";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { Icon } from "../../../../components/shell/dashboard/icons";
import {
  BUTTON,
  BUTTON_ACTION,
  BUTTON_DANGER,
  CONTROL_ICON,
} from "../../../../components/ui/controls";
import { CardMotion } from "../../../../components/ui/MotionPrimitives";
import type { ChamberSummaryItem } from "../../client/chamber-management";
import ChamberStatusBadge from "./ChamberStatusBadge";
import DeviceThumb from "./DeviceThumb";

export interface ChamberCardProps {
  item: ChamberSummaryItem;
  index: number;
  isAdmin: boolean;
  onDelete: (item: ChamberSummaryItem) => void;
}

/**
 * Kartu satu ruang deteksi pada halaman daftar (`/chambers`).
 * Menampilkan identitas, status koneksi, perangkat, kelompok aktif, status data,
 * serta aksi Buka dashboard, Edit, dan Hapus (ADMIN).
 */
export default function ChamberCard({
  item,
  index,
  isAdmin,
  onDelete,
}: ChamberCardProps) {
  const { t } = useI18n();
  const dashboardHref = `/chamber/${encodeURIComponent(item.code)}`;
  const editHref = `/chambers/${encodeURIComponent(item.code)}/edit`;

  return (
    <CardMotion
      index={index}
      className="flex flex-col gap-4 rounded-2xl border border-[var(--bd)] bg-[var(--nav)] p-4 md:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <DeviceThumb />
          <div className="flex min-w-0 flex-col">
            <h2 className="m-0 truncate text-base font-bold leading-6 text-[var(--tx)]">
              {item.name}
            </h2>
            <span className="v2-mono truncate text-xs leading-4 text-[var(--mu)]">
              {item.code}
            </span>
          </div>
        </div>
        <ChamberStatusBadge isOnline={item.isOnline} />
      </div>

      <dl className="m-0 flex flex-col gap-2 text-sm leading-5">
        <div className="flex items-baseline justify-between gap-4">
          <dt className="shrink-0 text-[var(--mu)]">{t("chambers.field.device")}</dt>
          <dd className="m-0 min-w-0 truncate text-right font-semibold text-[var(--tx)]">
            {item.deviceId ? (
              <span className="v2-mono">{item.deviceId.toUpperCase()}</span>
            ) : (
              t("chambers.noDeviceShort")
            )}
          </dd>
        </div>

        <div className="flex items-baseline justify-between gap-4">
          <dt className="shrink-0 text-[var(--mu)]">
            {t("chambers.field.activeBatch")}
          </dt>
          <dd className="m-0 min-w-0 truncate text-right font-semibold text-[var(--tx)]">
            {item.activeBatchId ? (
              <span className="v2-mono">{item.activeBatchId}</span>
            ) : (
              t("chambers.none")
            )}
          </dd>
        </div>

        <div className="flex items-baseline justify-between gap-4">
          <dt className="shrink-0 text-[var(--mu)]">{t("chambers.field.data")}</dt>
          <dd className="m-0 min-w-0 truncate text-right font-semibold text-[var(--tx)]">
            {t(item.hasData ? "chambers.dataIncoming" : "chambers.noDataYet")}
          </dd>
        </div>
      </dl>

      <div className="mt-auto flex flex-col gap-2 pt-1">
        <Link href={dashboardHref} className={`${BUTTON_ACTION} w-full`}>
          <Icon name="grid" size={CONTROL_ICON} />
          {t("chambers.openDashboard")}
        </Link>

        {isAdmin && (
          <div className="grid grid-cols-2 gap-2">
            <Link href={editHref} className={`${BUTTON} w-full`}>
              <Icon name="pencil" size={CONTROL_ICON} />
              {t("chambers.edit")}
            </Link>
            <button
              type="button"
              onClick={() => onDelete(item)}
              className={`${BUTTON_DANGER} w-full`}
            >
              <Icon name="trash" size={CONTROL_ICON} />
              {t("chambers.delete")}
            </button>
          </div>
        )}
      </div>
    </CardMotion>
  );
}
