import type { ReactNode } from "react";

/**
  * Kepala halaman v2: judul, subjudul di baris bawahnya, dan satu aksi di kanan.
 * `back` (tautan kembali) tampil di atas judul.
 * Dipakai semua halaman v2 supaya letaknya sama (handbook/design-system.md §11.4.5).
 */
export default function PageHeader({
  title,
  subtitle,
  action,
  back,
  badge,
  eyebrow,
}: {
  title: string;
  subtitle: ReactNode;
  action?: ReactNode;
  back?: ReactNode;
  /** Chip status di samping judul. */
  badge?: ReactNode;
  /** Chip di atas judul (halaman Hasil: timepoint dan status). */
  eyebrow?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      {back}
      {eyebrow && <div className="flex flex-wrap items-center gap-2">{eyebrow}</div>}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="m-0 break-words text-2xl font-bold leading-8 text-[var(--tx)]">{title}</h1>
            {badge}
          </div>
          <p className="m-0 text-sm leading-5 text-[var(--mu)]">{subtitle}</p>
        </div>
        {action}
      </div>
    </div>
  );
}
