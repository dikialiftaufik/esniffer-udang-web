"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Cangkang dialog modal v2 (`<dialog>` + `showModal()`): Esc dan klik latar
 * memanggil `onClose`, fokus kembali ke pemicu bila pemicunya masih ada.
 * Pasang hanya saat dialog harus tampil.
 */
export default function ModalShell({
  labelledBy,
  describedBy,
  onClose,
  children,
}: {
  labelledBy: string;
  describedBy: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    // Dialog dilepas dari DOM saat ditutup: kembalikan fokus ke pemicunya sendiri.
    const trigger = document.activeElement as HTMLElement | null;
    const dialog = ref.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (trigger?.isConnected) trigger.focus();
    };
  }, []);

  return (
    /* `v2 contents`: token design system tetap tersedia di halaman lama tanpa menambah kotak. */
    <div className="v2 contents">
      <dialog
        ref={ref}
        role="alertdialog"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        /* Esc ditangani di `cancel` (langsung), karena peristiwa `close` baru dikirim saat
           browser menggambar frame. `close` yang tertunda dari pasang-ulang diabaikan. */
        onCancel={(e) => {
          e.preventDefault();
          onClose();
        }}
        onClose={(e) => !e.currentTarget.open && onClose()}
        onClick={(e) => e.target === e.currentTarget && onClose()}
        className="m-auto w-[calc(100vw-32px)] max-w-80 rounded-2xl border border-[var(--menubd)] bg-[var(--menu)] p-0 text-[var(--tx)] backdrop:bg-black/60"
      >
        <div className="flex flex-col items-center gap-4 p-6 text-center">{children}</div>
      </dialog>
    </div>
  );
}
