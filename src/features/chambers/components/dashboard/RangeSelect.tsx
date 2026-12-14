"use client";

import { useI18n } from "../../../../client/i18n/I18nProvider";
import { Icon } from "../../../../components/shell/dashboard/icons";
import { optionCheck, optionItem, panel } from "../../../../components/shell/dashboard/styles";
import { useMenu } from "../../../../components/shell/dashboard/useMenu";
import { rangeLabel } from "../../client/range-label";
import { RANGE_GROUPS, type RangeKey } from "../../client/ranges";
import { BUTTON, CONTROL_ICON } from "../../../../components/ui/controls";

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
        className={`${BUTTON} w-full min-w-40 justify-between @min-[640px]:w-auto`}
      >
        <span>{label}</span>
        <Icon
          name="chevronDown"
          size={CONTROL_ICON}
          className={`transition-transform duration-150 ${isOpen ? "rotate-180" : ""}`}
        />
      </button>

      {isOpen && (
        <div
          ref={panelRef}
          role="listbox"
          aria-label={t("panel.rangeLabel")}
          onKeyDown={onPanelKeyDown}
          className={`${panel} left-0 right-0 top-12 max-h-[min(440px,60dvh)] w-auto overflow-auto p-2 @min-[640px]:left-auto @min-[640px]:w-[240px]`}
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
                className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-[0.06em] text-[var(--mu)]"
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
                  className={`${optionItem} min-h-11 text-base font-medium`}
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
