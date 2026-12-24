"use client";

import { useEffect, useId, useRef } from "react";
import { useI18n } from "../../client/i18n/I18nProvider";
import ModalShell from "./ModalShell";
import SuccessCheck from "./SuccessCheck";
import { BUTTON } from "./controls";

/** Lama tampilan berhasil sebelum menutup sendiri. */
export const SUCCESS_CLOSE_MS = 1800;

/** Isi dialog saat aksi berhasil; dipakai `SuccessModal` dan `ConfirmModal`. */
export function SuccessBody({
  titleId,
  messageId,
  message,
  onClose,
}: {
  titleId: string;
  messageId: string;
  message: string;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const timer = window.setTimeout(() => close.current(), SUCCESS_CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <>
      <SuccessCheck />
      <div role="status" className="flex flex-col gap-2">
        <h2 id={titleId} className="m-0 text-base font-bold leading-6 md:text-lg md:leading-7">{t("success.title")}</h2>
        <p id={messageId} className="m-0 break-words text-sm leading-5 text-[var(--mu)]">{message}</p>
      </div>
      <button type="button" autoFocus className={`${BUTTON} w-full`} onClick={onClose}>
        {t("success.close")}
      </button>
    </>
  );
}

/** Umpan balik berhasil untuk aksi yang dialognya sendiri sudah tertutup. */
export default function SuccessModal({ message, onClose }: { message: string; onClose: () => void }) {
  const titleId = useId();
  const messageId = useId();
  return (
    <ModalShell labelledBy={titleId} describedBy={messageId} onClose={onClose}>
      <SuccessBody titleId={titleId} messageId={messageId} message={message} onClose={onClose} />
    </ModalShell>
  );
}
