"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { Icon } from "../shell/dashboard/icons";
import { optionCheck, optionItem, panel } from "../shell/dashboard/styles";
import { useMenu } from "../shell/dashboard/useMenu";
import { CONTROL_ICON, COUNT_BADGE } from "./controls";

export interface SelectFieldProps {
  id: string;
  value: string;
  /** `[nilai, teks, jumlah?]`; jumlah tampil sebagai lencana di samping teks. */
  options: ReadonlyArray<readonly [string, string, string?]>;
  onChange: (value: string) => void;
  /** Id label kolom; dibacakan bersama pilihan yang aktif. */
  labelledBy?: string;
  /** Untuk kolom tanpa label terlihat (sel tabel). */
  ariaLabel?: string;
  describedBy?: string;
  invalid?: boolean;
}

/** Tinggi daftar paling banyak (`max-h-60`) ditambah jaraknya dari pemicu. */
const LIST_SPACE = 248;

/**
 * Pilihan tunggal bergaya v2, pengganti `<select>` bawaan. Daftarnya diposisikan
 * `fixed` terhadap pemicu supaya tidak terpotong tabel yang bergulir, dan
 * dibuka ke atas bila ruang di bawah tidak cukup.
 */
export default function SelectField({
  id,
  value,
  options,
  onChange,
  labelledBy,
  ariaLabel,
  describedBy,
  invalid,
}: SelectFieldProps) {
  const { isOpen, toggle, close, rootRef, triggerRef, panelRef, onPanelKeyDown } = useMenu({ closeOnTab: false });
  const [place, setPlace] = useState<CSSProperties>({});
  const [, selected = "—", count] = options.find(([option]) => option === value) ?? [];

  // Posisi `fixed` tidak ikut bergulir: tutup saat halaman digulir atau diubah ukurannya.
  useEffect(() => {
    if (!isOpen) return;
    const dismiss = (event: Event) => {
      // Target `resize` adalah window, bukan Node.
      if (!(event.target instanceof Node && panelRef.current?.contains(event.target))) close(false);
    };
    window.addEventListener("scroll", dismiss, true);
    window.addEventListener("resize", dismiss);
    return () => {
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", dismiss);
    };
  }, [isOpen, close, panelRef]);

  const openOrClose = () => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!isOpen && rect) {
      const below = window.innerHeight - rect.bottom;
      const up = below < LIST_SPACE && rect.top > below;
      setPlace({
        left: rect.left,
        width: rect.width,
        ...(up ? { top: "auto", bottom: window.innerHeight - rect.top + 8 } : { top: rect.bottom + 8 }),
      });
    }
    toggle();
  };

  return (
    <div ref={rootRef}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        onClick={openOrClose}
        onKeyDown={(e) => {
          if (!isOpen && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            openOrClose();
          }
        }}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-labelledby={labelledBy ? `${labelledBy} ${id}` : undefined}
        aria-label={ariaLabel ? [`${ariaLabel}: ${selected}`, count].filter(Boolean).join(" ") : undefined}
        aria-describedby={describedBy}
        data-invalid={invalid || undefined}
        className="box-border flex h-10 w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-lg border border-[var(--ctl)] bg-[var(--inp)] px-3 text-left text-sm leading-5 text-[var(--tx)] data-invalid:border-[var(--danger)]"
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className={`truncate ${value ? "" : "text-[var(--mu)]"}`}>{selected}</span>
          {count !== undefined && <span className={COUNT_BADGE}>{count}</span>}
        </span>
        <Icon name="chevronDown" size={CONTROL_ICON} className="shrink-0 text-[var(--mu)]" />
      </button>

      {isOpen && (
        <div
          ref={panelRef}
          role="listbox"
          aria-label={ariaLabel}
          aria-labelledby={labelledBy}
          onKeyDown={(e) => {
            // Fokus kembali ke pemicu dulu, lalu Tab berjalan dari sana.
            if (e.key === "Tab") close(true);
            else onPanelKeyDown(e);
          }}
          style={place}
          className={`${panel} !fixed flex max-h-60 min-w-32 flex-col gap-1 overflow-y-auto p-2`}
        >
          {options.map(([option, text, total]) => (
            <button
              key={option}
              type="button"
              role="option"
              aria-selected={option === value}
              tabIndex={-1}
              onClick={() => {
                onChange(option);
                close(true);
              }}
              className={`${optionItem} h-10 shrink-0 text-sm`}
            >
              <span className={optionCheck}>
                <Icon name="check" size={CONTROL_ICON} />
              </span>
              <span className="truncate">{text}</span>
              {total !== undefined && <span className={`${COUNT_BADGE} ml-auto`}>{total}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
