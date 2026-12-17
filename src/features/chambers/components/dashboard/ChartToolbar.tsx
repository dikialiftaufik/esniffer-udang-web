"use client";

import { useI18n } from "../../../../client/i18n/I18nProvider";
import { Icon, type IconName } from "../../../../components/shell/dashboard/icons";
import { divider, optionCheck, optionItem, panel } from "../../../../components/shell/dashboard/styles";
import { useMenu } from "../../../../components/shell/dashboard/useMenu";
import { BUTTON, CONTROL_ICON } from "../../../../components/ui/controls";
import { CHART_TYPE_GROUPS, type ChartType } from "../../client/chart-type";
import type { MessageKey } from "../../../../client/i18n/translate";

const TYPE_ICON: Record<ChartType, IconName> = {
  line: "typeLine",
  lineMarkers: "typeLineMarkers",
  step: "typeStep",
  area: "typeArea",
  baseline: "typeBaseline",
  columns: "typeColumns",
  range: "typeRange",
};

const TYPE_LABEL: Record<ChartType, MessageKey> = {
  line: "chartType.line",
  lineMarkers: "chartType.lineMarkers",
  step: "chartType.step",
  area: "chartType.area",
  baseline: "chartType.baseline",
  columns: "chartType.columns",
  range: "chartType.range",
};

export interface ChartToolbarProps {
  type: ChartType;
  onType: (type: ChartType) => void;
  /** Live tetapi tampilan dibekukan di waktu lampau. */
  isDetached: boolean;
  onBackToLive: () => void;
}

/**
 * Baris kontrol grafik: pemilih jenis grafik (menu pilihan, pola `useMenu`) dan,
 * hanya saat tampilan terlepas dari live, "Kembali ke terkini". Zoom dan geser
 * tanpa tombol (lihat `useChartViewport`).
 */
export default function ChartToolbar({ type, onType, isDetached, onBackToLive }: ChartToolbarProps) {
  const { t } = useI18n();
  const { isOpen, toggle, close, rootRef, triggerRef, panelRef, onPanelKeyDown } = useMenu();
  const current = t(TYPE_LABEL[type]);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative" ref={rootRef}>
        <button
          ref={triggerRef}
          type="button"
          onClick={toggle}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-label={`${t("chartType.label")}: ${current}`}
          title={t("chartType.label")}
          className={`${BUTTON} aria-expanded:bg-[var(--hov)]`}
        >
          <Icon name={TYPE_ICON[type]} size={CONTROL_ICON} />
          <span>{current}</span>
          <Icon
            name="chevronDown"
            size={CONTROL_ICON}
            className={`motion-safe:transition-transform ${isOpen ? "rotate-180" : ""}`}
          />
        </button>
        {isOpen && (
          <div className={`${panel} left-0 w-72 p-2`}>
            <div
              ref={panelRef}
              role="listbox"
              aria-label={t("chartType.label")}
              onKeyDown={onPanelKeyDown}
              className="flex flex-col"
            >
              {CHART_TYPE_GROUPS.map((group, index) => (
                <div key={group[0]} className="flex flex-col">
                  {index > 0 && <div role="separator" className={divider} />}
                  {group.map((option) => (
                    <button
                      key={option}
                      type="button"
                      role="option"
                      aria-selected={option === type}
                      onClick={() => {
                        onType(option);
                        close(true);
                      }}
                      className={`${optionItem} min-h-12 text-sm font-semibold leading-5`}
                    >
                      <Icon name={TYPE_ICON[option]} size={CONTROL_ICON + 4} />
                      <span className="flex-1">{t(TYPE_LABEL[option])}</span>
                      <span className={optionCheck}>
                        <Icon name="check" size={CONTROL_ICON} />
                      </span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      {isDetached && (
        <button type="button" onClick={onBackToLive} className={BUTTON}>
          <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[var(--onbd)] motion-safe:animate-pulse" />
          {t("chart.backToLive")}
        </button>
      )}
    </div>
  );
}
