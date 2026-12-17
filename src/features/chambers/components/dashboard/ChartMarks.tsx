import type { XTick } from "../../client/chart-view";

export type Place = "above" | "below" | "left";

/** Label berbingkai untuk titik Maks/Min/Terakhir; dijepit agar tetap di dalam plot. */
export function MarkerLabel({
  viewBox,
  text,
  place,
  bounds,
}: {
  viewBox?: { x?: number; y?: number; width?: number; height?: number };
  text: string;
  place: Place;
  bounds: [number, number];
}) {
  if (!viewBox) return null;
  const cx = (viewBox.x ?? 0) + (viewBox.width ?? 0) / 2;
  const cy = (viewBox.y ?? 0) + (viewBox.height ?? 0) / 2;
  // Lebar dibulatkan ke kelipatan 2 px agar tepi kotak tidak jatuh di setengah piksel.
  const width = Math.ceil((text.length * 7.4 + 18) / 2) * 2;
  const height = 24;
  const rawX = place === "left" ? cx - width - 12 : cx - width / 2;
  const x = Math.max(bounds[0], Math.min(rawX, bounds[1] - width));
  const rawY = place === "above" ? cy - height - 12 : place === "below" ? cy + 12 : cy - height / 2;
  // Jaring pengaman: tepi atas kotak (termasuk garis 1 px) tidak pernah keluar dari SVG.
  const y = Math.max(1, rawY);
  return (
    <g pointerEvents="none">
      <rect x={x} y={y} width={width} height={height} rx={6} fill="var(--nav)" stroke="var(--c)" />
      <text
        x={x + width / 2}
        y={y + height / 2}
        dominantBaseline="central"
        textAnchor="middle"
        fill="var(--tx)"
        fontSize={12}
        fontWeight={600}
      >
        {text}
      </text>
    </g>
  );
}

/** Tick X dua baris: jam, lalu tanggal pada tick pertama dan saat hari berganti. */
export function XTickLabel({
  x,
  y,
  payload,
  labels,
}: {
  x?: number;
  y?: number;
  payload?: { value?: number };
  labels: Map<number, XTick>;
}) {
  const tick = labels.get(Number(payload?.value));
  if (!tick) return null;
  return (
    <g transform={`translate(${x ?? 0},${y ?? 0})`}>
      <text textAnchor="middle" fill="var(--mu)" fontSize={12}>
        <tspan x={0} dy={14}>
          {tick.time}
        </tspan>
        {tick.date && (
          <tspan x={0} dy={16} fontWeight={600} fill="var(--lab)">
            {tick.date}
          </tspan>
        )}
      </text>
    </g>
  );
}
