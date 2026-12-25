"use client";

import { useI18n } from "../../../../client/i18n/I18nProvider";

/**
 * Lencana status koneksi perangkat (titik + teks, tidak hanya warna).
 */
export default function ChamberStatusBadge({ isOnline }: { isOnline: boolean }) {
  const { t } = useI18n();
  return (
    <span
      className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold leading-4 ${
        isOnline
          ? "border-[var(--onbd)] bg-[var(--onbg)] text-[var(--ontx)]"
          : "border-[var(--offbd)] bg-[var(--offbg)] text-[var(--offtx)]"
      }`}
    >
      <span
        aria-hidden="true"
        className={`h-2 w-2 rounded-full ${
          isOnline ? "bg-[var(--onbd)]" : "bg-[var(--offbd)]"
        }`}
      />
      {t(isOnline ? "panel.online" : "chambers.statusOffline")}
    </span>
  );
}
