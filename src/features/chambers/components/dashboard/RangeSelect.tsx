"use client";

import { useI18n } from "../../../../client/i18n/I18nProvider";
import { Icon } from "../../../../components/shell/dashboard/icons";
import { optionCheck, optionItem, panel } from "../../../../components/shell/dashboard/styles";
import { useMenu } from "../../../../components/shell/dashboard/useMenu";
import { rangeLabel } from "../../client/range-label";
import { RANGE_GROUPS, type RangeKey } from "../../client/ranges";

export interface RangeSelectProps {
  value: RangeKey;
  /** Teks tombol, mis. "15 menit terakhir" atau "Rentang: 15 menit". */
  label: string;
  onChange: (range: RangeKey) => void;
}

/**
 * Pemilih rentang berkelompok (Menit, Jam, Hari, Bulan) sebagai `listbox`:
 * panah atas/bawah, Home/End berpindah pilihan, Enter/Spasi memilih, Esc
 * menutup dan mengembalikan fokus ke tombol.
 */
export default function RangeSelect({ value, label, onChange }: RangeSelectProps) {
  const { t } = useI18n();
  const { isOpen, toggle, close, rootRef, triggerRef, panelRef, onPanelKeyDown } = useMenu();

  return (
    <div className="relative" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`${t("panel.rangeLabel")}: ${label}`}
        className="inline-flex min-h-11 min-w-[168px] cursor-pointer items-center justify-between gap-2.5 rounded-xl border border-[var(--mu)] bg-[var(--nav)] px-3.5 text-sm font-semibold text-[var(--tx)] hover:bg-[var(--hov)]"
      >
        <span>{label}</span>
        <Icon
          name="chevronDown"
          size={16}
          className={`transition-transform duration-150 ${isOpen ? "rotate-180" : ""}`}
        />
      </button>

      {isOpen && (
        <div
          ref={panelRef}
          role="listbox"
          aria-label={t("panel.rangeLabel")}
          onKeyDown={onPanelKeyDown}
          className={`${panel} right-0 max-h-[440px] w-[240px] overflow-auto p-1.5`}
        >
          {RANGE_GROUPS.map((group, index) => (
            <div
              key={group.labelKey}
              role="group"
              aria-labelledby={`range-group-${group.labelKey}`}
              className={index > 0 ? "mt-1 border-t border-[var(--bd)] pt-1" : ""}
            >
              <div
                id={`range-group-${group.labelKey}`}
                role="presentation"
                className="px-2.5 pb-1 pt-2 text-xs font-semibold uppercase tracking-[0.06em] text-[var(--mu)]"
              >
                {t(group.labelKey)}
              </div>
              {group.ranges.map((range) => (
                <button
                  key={range}
                  type="button"
                  role="option"
                  aria-selected={range === value}
                  onClick={() => {
                    onChange(range);
                    close(true);
                  }}
                  className={`${optionItem} min-h-11 text-[15px] font-medium`}
                >
                  <span className="flex-1">{rangeLabel(range, t, "long")}</span>
                  <span className={optionCheck}>
                    <Icon name="check" size={18} />
                  </span>
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
