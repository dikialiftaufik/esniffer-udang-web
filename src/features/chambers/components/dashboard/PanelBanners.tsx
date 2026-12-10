"use client";

import { useI18n } from "../../../../client/i18n/I18nProvider";
import { Icon } from "../../../../components/shell/dashboard/icons";
import type { PanelBanner } from "../../client/panel-banners";

const TONE: Record<PanelBanner["tone"], string> = {
  off: "border-[var(--offbd)] bg-[var(--offbg)] text-[var(--offtx)]",
  warn: "border-[var(--wbd)] bg-[var(--wbg)] text-[var(--wtx)]",
  danger: "border-[var(--danger)] bg-[var(--dangerbg)] text-[var(--danger)]",
};

/** Banner panel (offline, server bermasalah, ingest, DHT): ikon + teks, bukan warna saja. */
export default function PanelBanners({
  banners,
  onBrowseHistory,
}: {
  banners: PanelBanner[];
  onBrowseHistory: () => void;
}) {
  const { t } = useI18n();
  if (banners.length === 0) return null;
  return (
    <div className="flex flex-col gap-3">
      {banners.map((banner) => (
        <div
          key={banner.id}
          className={`flex flex-wrap items-center justify-between gap-x-5 gap-y-3 rounded-xl border px-4 py-3 text-sm font-medium ${TONE[banner.tone]}`}
        >
          <p role={banner.role} className="m-0 flex items-start gap-2.5">
            <Icon name="alert" size={20} className="mt-px shrink-0" />
            <span>{banner.parts.map((part) => t(part.key, part.params)).join(" ")}</span>
          </p>
          {banner.action === "browse-history" && (
            <button
              type="button"
              onClick={onBrowseHistory}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[10px] border border-current bg-transparent px-3.5 text-sm font-semibold text-inherit hover:bg-[var(--hov)]"
            >
              <Icon name="clock" size={18} />
              {t("panel.browseHistory")}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
