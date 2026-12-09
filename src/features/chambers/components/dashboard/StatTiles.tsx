"use client";

import { useI18n } from "../../../../client/i18n/I18nProvider";
import type { TileView } from "../../client/stat-tiles";

/** Lima tile statistik (5 → 3 → 2 kolom) dari ringkasan rentang halaman. */
export default function StatTiles({ tiles, busy }: { tiles: TileView[]; busy: boolean }) {
  const { t } = useI18n();
  return (
    <dl
      aria-busy={busy}
      className="m-0 grid grid-cols-5 gap-3 max-[1280px]:grid-cols-3 max-[760px]:grid-cols-2"
    >
      {tiles.map((tile) => (
        <div
          key={tile.labelKey}
          className="min-w-0 rounded-xl border border-[var(--bd)] bg-[var(--st)] px-4 py-3"
        >
          <dt className="text-[13px] font-semibold text-[var(--mu)]">{t(tile.labelKey)}</dt>
          <dd className="m-0 mt-0.5 text-[22px] font-bold text-[var(--tx)]">{tile.value}</dd>
          <dd className="m-0 mt-0.5 min-h-[1lh] text-[13px] text-[var(--mu)]">
            {tile.sub ? t(tile.sub.key, tile.sub.params) : ""}
          </dd>
        </div>
      ))}
    </dl>
  );
}
