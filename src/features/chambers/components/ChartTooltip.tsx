"use client";

import { GAS_COLORS } from "../client/sensor-colors";
import { SERIES_LABELS, GAS_SERIES } from "./GasSeriesLines";
import type { SeriesKey } from "../client/series";
import { formatTooltipTimestamp } from "../client/series";

interface TooltipEntry {
  dataKey?: string | number;
  value?: number | string | null;
}

interface ChartTooltipProps {
  active?: boolean;
  label?: number | string;
  payload?: readonly TooltipEntry[];
}

const SERIES_BY_KEY = new Map<string, (typeof GAS_SERIES)[number]>(
  GAS_SERIES.map((series) => [series.key, series]),
);

/**
 * Tooltip grafik sesuai design system §11.3: latar inverse (terang di tema
 * gelap), baris waktu dengan persepuluh detik, lalu satu baris per sensor yang
 * punya nilai pada waktu itu. Warna titik mengikuti identitas sensor sehingga
 * nilai mana milik garis mana tidak perlu ditebak.
 */
export default function ChartTooltip({
  active,
  label,
  payload,
}: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const ts = Number(label);
  const rows = payload
    .map((entry) => {
      const key = String(entry.dataKey ?? "") as SeriesKey;
      const series = SERIES_BY_KEY.get(key);
      const value = entry.value;
      if (!series || typeof value !== "number" || !Number.isFinite(value)) {
        return null;
      }
      return { key, series, value };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null);

  return (
    <div className="w-[212px] rounded-[10px] border border-[#B9C6D6] bg-[#E8EEF6] px-3.5 py-2 shadow-[0_10px_30px_rgba(0,0,0,0.35)]">
      <p className="text-[11px] font-mono text-[#475569]">
        {Number.isFinite(ts) ? formatTooltipTimestamp(ts) : ""}
      </p>
      {rows.length === 0 ? (
        <p className="mt-1 text-[11px] font-mono text-[#475569]">
          Tidak ada nilai pada waktu ini.
        </p>
      ) : (
        <ul className="mt-1.5 flex flex-col gap-1">
          {rows.map(({ key, series, value }) => (
            <li key={key} className="flex items-baseline gap-1.5">
              <span
                aria-hidden="true"
                className="mt-[3px] inline-block h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: GAS_COLORS[key].line }}
              />
              <span className="text-[11px] font-mono text-[#475569]">
                {SERIES_LABELS[key]}
              </span>
              <span className="ml-auto text-[13px] font-bold font-mono text-[#0F172A] tabular-nums">
                {value.toFixed(2)}
                <span className="ml-1 text-[10px] font-semibold text-[#475569]">
                  raw
                </span>
              </span>
              <span className="sr-only">{series.label}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
