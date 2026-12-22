"use client";

import { useI18n } from "../../../../client/i18n/I18nProvider";
import { PANEL, SUBTITLE } from "./styles.ts";

const ITEMS = [
  ["empty", "bg-[var(--mu)]"],
  ["active", "bg-[var(--infotx)]"],
  ["filled", "bg-[var(--ontx)]"],
  ["error", "bg-[var(--danger)]"],
] as const;

export default function StageLegend() {
  const { t } = useI18n();
  return (
    <div className={PANEL}>
      <h2 className={SUBTITLE}>{t("wizard.legend")}</h2>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {ITEMS.map(([status, color]) => (
          <li key={status} className="flex items-center justify-between gap-4 text-sm leading-5 text-[var(--tx)]">
            {t(`wizard.status.${status}`)}
            <span aria-hidden="true" className={`h-2 w-2 rounded-lg ${color}`} />
          </li>
        ))}
      </ul>
    </div>
  );
}
