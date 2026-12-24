"use client";

import { useId, useState } from "react";
import { useI18n } from "../../client/i18n/I18nProvider";
import { Icon, type IconName } from "../shell/dashboard/icons";
import ModalShell, { DIALOG_ACTIONS } from "./ModalShell";
import { SuccessBody } from "./SuccessModal";
import { BUTTON, BUTTON_DANGER, CONTROL_ICON } from "./controls";

export interface ConfirmModalProps {
  title: string;
  /** Akibat aksinya, mis. apa yang hilang dan apakah bisa dikembalikan. */
  message: string;
  /** Kata kerja + objek ("Hapus draf"), bukan "OK" atau "Ya". */
  confirmLabel: string;
  cancelLabel: string;
  /** Ikon aksi di tombol konfirmasi. */
  confirmIcon?: IconName;
  /** Kalimat hasil yang menggantikan isi dialog setelah aksi berhasil. */
  successMessage: string;
  /** Alasan gagal; hanya ditampilkan setelah percobaan yang gagal. */
  error?: string | null;
  /** Kembalikan `false` (atau lempar galat) bila aksinya gagal. */
  onConfirm: () => unknown;
  /** Menutup dialog: batal, atau selesai setelah berhasil. */
  onCancel: () => void;
}

/**
 * Konfirmasi aksi merusak: ikon peringatan, judul, pesan, lalu tombol batal
 * (fokus awal) dan tombol bahaya dalam satu baris. Selama diproses dialog tidak bisa ditutup;
 * setelah berhasil isinya menjadi centang animasi yang menutup sendiri.
 */
export default function ConfirmModal({
  title,
  message,
  confirmLabel,
  cancelLabel,
  confirmIcon = "trash",
  successMessage,
  error,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const { t } = useI18n();
  const titleId = useId();
  const messageId = useId();
  const [phase, setPhase] = useState<"idle" | "busy" | "failed" | "done">("idle");

  const confirm = async () => {
    setPhase("busy");
    try {
      setPhase((await onConfirm()) === false ? "failed" : "done");
    } catch {
      setPhase("failed");
    }
  };

  return (
    <ModalShell labelledBy={titleId} describedBy={messageId} onClose={() => phase !== "busy" && onCancel()}>
      {phase === "done" ? (
        <SuccessBody titleId={titleId} messageId={messageId} message={successMessage} onClose={onCancel} />
      ) : (
        <>
          <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--dangerbg)] text-[var(--danger)]">
            <Icon name="alert" size={24} />
          </span>
          <div className="flex flex-col gap-2">
            <h2 id={titleId} className="m-0 text-base font-bold leading-6 md:text-lg md:leading-7">{title}</h2>
            <p id={messageId} className="m-0 break-words text-sm leading-5 text-[var(--mu)]">{message}</p>
          </div>
          {phase === "failed" && error && (
            <p role="alert" className="m-0 text-sm font-semibold leading-5 text-[var(--danger)]">{error}</p>
          )}
          <div className={DIALOG_ACTIONS}>
            <button type="button" autoFocus className={`${BUTTON} shrink-0`} disabled={phase === "busy"} onClick={onCancel}>
              {cancelLabel}
            </button>
            <button type="button" className={`${BUTTON_DANGER} flex-1`} disabled={phase === "busy"} onClick={() => void confirm()}>
              <Icon name={confirmIcon} size={CONTROL_ICON} />
              {phase === "busy" ? t("confirm.busy") : confirmLabel}
            </button>
          </div>
        </>
      )}
    </ModalShell>
  );
}
