"use client";

import { useState } from "react";
import SuccessCheck from "./SuccessCheck";

interface SuccessNoticeProps {
  message: string | null;
  onDismiss: () => void;
  dismissLabel?: string;
}

/**
 * Pemberitahuan sukses untuk aksi mutasi (hapus batch, hapus foto, unggah,
 * kunci, sesi). Memakai `role="status"` + aria-live polite supaya pembaca
 * layar mengumumkan hasil tanpa memutus alur, melayang di sudut kanan bawah
 * agar tetap terlihat walau pengguna sedang menggulir, lalu menghilang
 * sendiri setelah 5 detik atau saat tombol tutup ditekan.
 */
export default function SuccessNotice({
  message,
  onDismiss,
  dismissLabel = "Tutup pemberitahuan",
}: SuccessNoticeProps) {
  return (
    <div className="v2 contents">
      <div
        role="status"
        aria-live="polite"
        className={
          message
            ? "fixed bottom-4 right-4 left-4 z-50 flex items-center gap-4 rounded-xl border border-[var(--menubd)] bg-[var(--menu)] p-4 text-sm leading-5 text-[var(--tx)] shadow-lg md:left-auto md:max-w-md"
            : "sr-only"
        }
      >
        {message && (
          <>
            {/* `key` memutar ulang animasi untuk tiap pesan baru. */}
            <SuccessCheck key={message} size="sm" />
            <span className="min-w-0 flex-1">{message}</span>
            <button
              type="button"
              onClick={onDismiss}
              aria-label={dismissLabel}
              className="h-6 w-6 shrink-0 cursor-pointer rounded-lg leading-none text-[var(--mu)] hover:bg-[var(--hov)]"
            >
              ×
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/** State + timer untuk menampilkan satu pemberitahuan sukses per aksi. */
export function useSuccessNotice() {
  const [message, setMessage] = useState<string | null>(null);
  const notify = (text: string) => {
    setMessage(text);
    // Bersihkan hanya bila pesan belum diganti oleh aksi lain.
    window.setTimeout(
      () => setMessage((current) => (current === text ? null : current)),
      5000,
    );
  };
  return { message, notify, dismiss: () => setMessage(null) };
}
