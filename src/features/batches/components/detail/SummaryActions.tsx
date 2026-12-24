"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { Icon } from "../../../../components/shell/dashboard/icons";
import { divider, menuItem, panel } from "../../../../components/shell/dashboard/styles";
import { useMenu } from "../../../../components/shell/dashboard/useMenu";
import { BUTTON, BUTTON_DANGER, BUTTON_PRIMARY, CONTROL_ICON } from "../../../../components/ui/controls";
import type { BatchDetail } from "../../model/view-types.ts";
import DeleteBatchDialog from "./DeleteBatchDialog";

export default function SummaryActions({
  batch,
  isAdmin,
  apiFetch,
}: {
  batch: BatchDetail;
  isAdmin: boolean;
  apiFetch: (input: string, init?: RequestInit) => Promise<Response>;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);
  const { isOpen, toggle, close, rootRef, triggerRef, panelRef, onPanelKeyDown } = useMenu();
  const pick = () => close(false);
  const id = encodeURIComponent(batch.batchId);
  const exportUrl = `/api/v1/batches/${id}/export`;

  const downloads = [
    { href: `${exportUrl}?format=metadata`, label: t("detail.summary.exportData") },
    { href: exportUrl, label: t("detail.summary.exportSensor") },
  ];

  return (
    <>
      {/* Di ponsel semua aksi masuk satu menu; mulai 768 px tombolnya tampil. */}
      <div ref={rootRef} className="relative md:hidden">
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="menu"
          aria-expanded={isOpen}
          onClick={toggle}
          className={BUTTON}
        >
          {t("detail.summary.actions")}
          <Icon name="chevronDown" size={CONTROL_ICON} />
        </button>
        {/* Tetap terpasang saat tertutup agar tautan unduh tidak dilepas sebelum diproses browser. */}
        <div
          ref={panelRef}
          role="menu"
          aria-label={t("detail.summary.actions")}
          hidden={!isOpen}
          onKeyDown={onPanelKeyDown}
          className={`${panel} right-0 w-60 p-2`}
        >
          {isAdmin && (
            <Link role="menuitem" href={`/batches/${id}/edit`} onClick={pick} className={menuItem}>
              <Icon name="pencil" size={CONTROL_ICON} />
              {t("detail.summary.edit")}
            </Link>
          )}
          {downloads.map((file) => (
            <a key={file.href} role="menuitem" href={file.href} download onClick={pick} className={menuItem}>
              <Icon name="download" size={CONTROL_ICON} />
              {file.label}
            </a>
          ))}
          {isAdmin && (
            <>
              <div role="separator" className={divider} />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  close(true);
                  setDeleting(true);
                }}
                className={`${menuItem} text-[var(--danger)]`}
              >
                <Icon name="trash" size={CONTROL_ICON} />
                {t("detail.summary.delete")}
              </button>
            </>
          )}
        </div>
      </div>
      <div className="hidden gap-2 md:flex md:flex-wrap">
        {isAdmin && (
          <Link href={`/batches/${id}/edit`} className={BUTTON}>
            <Icon name="pencil" size={CONTROL_ICON} />
            {t("detail.summary.edit")}
          </Link>
        )}
        {downloads.map((file) => (
          <a key={file.href} href={file.href} download className={BUTTON_PRIMARY}>
            <Icon name="download" size={CONTROL_ICON} />
            {file.label}
          </a>
        ))}
        {isAdmin && (
          <button type="button" onClick={() => setDeleting(true)} className={BUTTON_DANGER}>
            <Icon name="trash" size={CONTROL_ICON} />
            {t("detail.summary.delete")}
          </button>
        )}
      </div>
      {deleting && (
        <DeleteBatchDialog
          batchId={batch.batchId}
          stageCount={batch.sampleGroups.reduce((sum, g) => sum + g.sessions.length, 0)}
          photoCount={batch.photos.length}
          apiFetch={apiFetch}
          onCancel={() => setDeleting(false)}
          onDeleted={() => router.replace("/batches")}
        />
      )}
    </>
  );
}
