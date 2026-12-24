"use client";

import { useId } from "react";
import { Icon, type IconName } from "../shell/dashboard/icons";
import ModalShell, { DIALOG_ACTIONS } from "./ModalShell";
import { BUTTON, BUTTON_ACTION, CONTROL_ICON } from "./controls";

/**
 * Pertanyaan singkat sebelum melanjutkan (tinggalkan halaman, pindah tahap).
 * Dialog langsung tertutup sesudah dipilih; hasilnya terlihat di halaman. Untuk
 * aksi yang hasilnya ditunggu di dalam dialog (hapus, simpan) pakai `ConfirmModal`.
 */
export default function ChoiceModal({
  title,
  message,
  confirmLabel,
  cancelLabel,
  confirmIcon,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  confirmIcon: IconName;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const titleId = useId();
  const messageId = useId();
  return (
    <ModalShell labelledBy={titleId} describedBy={messageId} onClose={onCancel}>
      <div className="flex flex-col gap-2">
        <h2 id={titleId} className="m-0 text-base font-bold leading-6 md:text-lg md:leading-7">{title}</h2>
        <p id={messageId} className="m-0 break-words text-sm leading-5 text-[var(--mu)]">{message}</p>
      </div>
      <div className={DIALOG_ACTIONS}>
        <button type="button" autoFocus className={`${BUTTON} shrink-0`} onClick={onCancel}>
          {cancelLabel}
        </button>
        <button type="button" className={`${BUTTON_ACTION} flex-1`} onClick={onConfirm}>
          <Icon name={confirmIcon} size={CONTROL_ICON} />
          {confirmLabel}
        </button>
      </div>
    </ModalShell>
  );
}
