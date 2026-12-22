"use client";

import { useId } from "react";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { Icon } from "../../../../components/shell/dashboard/icons";
import { panel } from "../../../../components/shell/dashboard/styles";
import { useMenu } from "../../../../components/shell/dashboard/useMenu";
import { BUTTON_ICON, CONTROL_ICON } from "../../../../components/ui/controls";

/**
 * Toggletip "cara membaca grafik": hanya ikon "i" di ujung kanan baris legenda.
 * Klik/Enter membuka keterangan ("—", garis terputus, titik tunggal); klik di
 * luar atau Esc menutup. Tidak memakai `title` saja karena tidak terbaca di
 * layar sentuh.
 */
export default function ChartGapsInfo() {
  const { t } = useI18n();
  const { isOpen, toggle, rootRef, triggerRef, panelRef } = useMenu({
    closeOnTab: false,
    focusFirst: false,
  });
  const noteId = useId();

  return (
    // -my-3: target sentuh tetap 40 px tanpa membuat baris legenda (16 px) membengkak.
    <div className="relative -my-3 ml-auto" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        aria-expanded={isOpen}
        aria-controls={isOpen ? noteId : undefined}
        aria-label={t("chart.gapsInfo")}
        title={t("chart.gapsInfo")}
        className={`${BUTTON_ICON} border-transparent bg-transparent text-[var(--mu)] hover:text-[var(--tx)] aria-expanded:bg-[var(--hov)] aria-expanded:text-[var(--tx)]`}
      >
        <Icon name="info" size={CONTROL_ICON} />
      </button>
      {isOpen && (
        <div
          ref={panelRef}
          id={noteId}
          role="note"
          className={`${panel} right-0 w-72 p-4`}
        >
          <p className="m-0 text-sm leading-5 text-[var(--tx)]">{t("chart.gapsNote")}</p>
          <p className="m-0 mt-2 text-sm leading-5 text-[var(--tx)]">{t("chart.zoomHint")}</p>
        </div>
      )}
    </div>
  );
}
