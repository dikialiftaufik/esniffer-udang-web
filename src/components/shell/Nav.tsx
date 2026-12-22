"use client";

import { useI18n } from "../../client/i18n/I18nProvider";
import Link from "next/link";

export interface ChamberNavItem {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
}

export interface NavProps {
  chambers: ChamberNavItem[];
  /** Parameter `/chamber/[chamberId]` yang sedang dibuka, null bila bukan halaman chamber. */
  currentChamberParam: string | null;
  isAdmin: boolean;
  onAddChamber: () => void;
}

/** Chamber aktif di navigasi: cocok lewat kode/ID, atau nomor urut lama `/chamber/1`. */
function isChamberActive(
  chamber: ChamberNavItem,
  index: number,
  currentChamberParam: string | null,
): boolean {
  if (!currentChamberParam) return false;
  if (
    currentChamberParam === chamber.code ||
    currentChamberParam === chamber.id
  )
    return true;
  const numericParam = parseInt(currentChamberParam, 10);
  return !isNaN(numericParam) && numericParam === index + 1;
}

/** Navigasi chamber di header: daftar chamber + tombol tambah untuk ADMIN. */
export default function Nav({
  chambers,
  currentChamberParam,
  isAdmin,
  onAddChamber,
}: NavProps) {
  const { t } = useI18n();
  return (
    <nav
      aria-label="Chamber Navigation"
      className="flex items-center p-1 rounded-xl bg-black/25 border border-white/10 backdrop-blur-md overflow-x-auto max-w-full gap-1"
    >
      {chambers.length > 0 ? (
        chambers.map((chamber, index) => {
          const active = isChamberActive(chamber, index, currentChamberParam);
          return (
            <Link
              key={chamber.id}
              href={`/chamber/${encodeURIComponent(chamber.code)}`}
              className={`px-4 py-2 rounded-lg font-mono text-xs md:text-sm font-semibold transition-all whitespace-nowrap ${
                active
                  ? "bg-cyan-500/25 text-cyan-200 border border-cyan-400/40 shadow-sm shadow-cyan-500/20"
                  : "text-white/60 hover:text-white hover:bg-white/5"
              }`}
              aria-current={active ? "page" : undefined}
            >
              {chamber.name || chamber.code}
            </Link>
          );
        })
      ) : (
        <div className="flex gap-2">
          <Link
            href="/chamber/CH-01"
            className={`px-4 py-2 rounded-lg font-mono text-xs md:text-sm font-semibold transition-all ${
              currentChamberParam === "CH-01" || currentChamberParam === "1"
                ? "bg-cyan-500/25 text-cyan-200 border border-cyan-400/40"
                : "text-white/60 hover:text-white"
            }`}
          >
            Chamber 1
          </Link>
          <Link
            href="/chamber/CH-02"
            className={`px-4 py-2 rounded-lg font-mono text-xs md:text-sm font-semibold transition-all ${
              currentChamberParam === "CH-02" || currentChamberParam === "2"
                ? "bg-cyan-500/25 text-cyan-200 border border-cyan-400/40"
                : "text-white/60 hover:text-white"
            }`}
          >
            Chamber 2
          </Link>
        </div>
      )}

      {isAdmin && (
        <button
          type="button"
          onClick={onAddChamber}
          title={t("detail.shell.addChamberNew")}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono text-xs md:text-sm font-semibold text-cyan-300 hover:text-white hover:bg-cyan-500/20 border border-dashed border-cyan-400/40 transition-all whitespace-nowrap cursor-pointer shrink-0 ml-1"
        >
          <svg
            className="w-3.5 h-3.5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2.5}
              d="M12 4v16m8-8H4"
            />
          </svg>
          <span>+ Chamber</span>
        </button>
      )}
    </nav>
  );
}
