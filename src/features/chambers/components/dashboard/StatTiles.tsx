"use client";

import { useI18n } from "../../../../client/i18n/I18nProvider";
import type { TileView } from "../../client/stat-tiles";

/** Lima tile statistik (5 → 3 → 2 kolom) dari ringkasan rentang halaman. */
export default function StatTiles({ tiles, busy }: { tiles: TileView[]; busy: boolean }) {
  const { t } = useI18n();
  return (
    <dl
      aria-busy={busy}
      className="m-0 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5 [&>*:last-child]:col-span-2 md:[&>*:last-child]:col-span-1"
    >
      {tiles.map((tile) => (
        <div
          key={tile.labelKey}
          className="min-w-0 rounded-xl border border-[var(--bd)] bg-[var(--st)] px-4 py-3"
        >
          <dt className="text-xs font-semibold leading-4 text-[var(--mu)]">{t(tile.labelKey)}</dt>
          <dd className="m-0 mt-1 text-xl font-bold leading-7 text-[var(--tx)]">{tile.value}</dd>
          <dd className="m-0 min-h-4 text-xs leading-4 text-[var(--mu)]">
            {tile.sub ? t(tile.sub.key, tile.sub.params) : ""}
          </dd>
        </div>
      ))}
    </dl>
  );
}
