"use client";

import type { ChartNotice } from "../client/chart-notice";

/** Spinner saat muat penuh pertama (belum ada baris sama sekali). */
export function ChartLoading() {
  return (
    <div className="flex items-center justify-center h-full text-white/50 font-mono text-sm">
      <div className="flex items-center gap-2">
        <svg
          className="animate-spin h-5 w-5 text-cyan-400"
          fill="none"
          viewBox="0 0 24 24"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8v8H4z"
          />
        </svg>
        <span>Memuat data deret waktu...</span>
      </div>
    </div>
  );
}

export function ChartFetchError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center h-full text-rose-300/80 font-mono text-xs gap-2 p-4 text-center">
      <svg
        className="w-8 h-8 text-rose-400"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
        />
      </svg>
      <span>{message}</span>
      <button
        onClick={onRetry}
        className="px-3 py-1 bg-white/10 hover:bg-white/20 rounded-lg text-white font-mono text-xs"
      >
        Coba Lagi
      </button>
    </div>
  );
}

/** Jendela tanpa nilai: jelaskan sebabnya dan tawarkan aksi lanjutan. */
export function ChartNoticeView({
  notice,
  onPinLast,
  onUnpin,
}: {
  notice: ChartNotice;
  onPinLast: () => void;
  onUnpin: () => void;
}) {
  const actionLabel =
    notice.action === "pin-last" ? "Tampilkan data terakhir" : "Kembali live";
  const onAction = notice.action === "pin-last" ? onPinLast : onUnpin;
  return (
    <div className="flex flex-col items-center justify-center h-full text-white/40 font-mono text-sm gap-3 p-4 text-center">
      <span>{notice.message}</span>
      {notice.action !== null && (
        <button
          onClick={onAction}
          className="px-3 py-1 min-h-[44px] bg-white/10 hover:bg-white/20 rounded-lg text-white font-mono text-xs"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
