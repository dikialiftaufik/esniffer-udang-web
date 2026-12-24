"use client";

import { formatNumber } from "../../../../client/i18n/format";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { DETAIL_TABS, type DetailTab } from "../../model/detail-view.ts";

const LABEL_KEY = {
  ringkasan: "detail.tabs.summary",
  foto: "detail.tabs.photos",
  sr: "detail.tabs.room",
  sd: "detail.tabs.cold",
} as const;

export default function DetailTabs({
  tab,
  photoCount,
  onChange,
}: {
  tab: DetailTab;
  photoCount: number;
  onChange: (tab: DetailTab) => void;
}) {
  const { t, locale } = useI18n();
  const badge: Record<DetailTab, string | null> = {
    ringkasan: null,
    foto: formatNumber(locale, photoCount, 0),
    sr: "SR",
    sd: "SD",
  };
  return (
    // Ponsel: kisi 2 × 2 agar keempat tab terlihat tanpa digulir; md: satu baris.
    <div role="group" aria-label={t("detail.tabs.label")} className="grid min-w-0 grid-cols-2 border-b border-[var(--bd)] md:flex md:gap-2">
        {DETAIL_TABS.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={tab === value}
            onClick={() => onChange(value)}
            className="group -mb-px inline-flex h-10 min-w-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap border-b-2 border-transparent px-2 md:px-4 text-sm font-semibold leading-5 text-[var(--mu)] hover:bg-[var(--hov)] aria-pressed:border-[var(--navontx)] aria-pressed:text-[var(--navontx)]"
          >
            {t(LABEL_KEY[value])}
            {badge[value] !== null && (
              <span className="rounded-lg bg-[var(--st)] px-2 text-sm leading-5 text-[var(--tx)] group-aria-pressed:bg-[var(--navon)] group-aria-pressed:text-[var(--navontx)]">
                {badge[value]}
              </span>
            )}
          </button>
        ))}
    </div>
  );
}
