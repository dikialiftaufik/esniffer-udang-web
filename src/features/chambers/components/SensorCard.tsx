export interface SensorCardProps {
  imageSrc: string;
  name: string;
  compound?: string;
  value?: number | string | null;
  unit?: string;
  quality?: string | null;
  dotColor: string;
  unitColor: string;
  /** Angka berasal dari pembacaan valid terakhir (sensor sedang error). */
  isLastValid?: boolean;
  /** Label waktu nilai valid terakhir, mis. "Terakhir valid: 14:00:05 WIB". */
  lastValidLabel?: string | null;
}

export default function SensorCard({
  imageSrc,
  name,
  compound,
  value,
  unit,
  quality,
  dotColor,
  unitColor,
  isLastValid = false,
  lastValidLabel = null,
}: SensorCardProps) {
  // Determine display value: null/undefined renders as '--'
  const hasExplicitValue = value !== undefined;
  const displayVal =
    value === null || value === undefined
      ? "--"
      : typeof value === "number"
        ? value.toFixed(2)
        : value;

  const renderQualityBadge = () => {
    if (!quality || quality === "OK") return null;
    return (
      <span className="text-[9px] font-mono px-1 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 uppercase tracking-widest font-semibold mt-1">
        {quality}
      </span>
    );
  };

  return (
    <div className="bg-white/10 backdrop-blur-lg border border-white/20 rounded-2xl p-4 flex flex-col items-center text-center shadow-[0_8px_32px_0_rgba(0,0,0,0.3)] hover:bg-white/15 transition-all">
      <div className="w-20 h-20 relative rounded-xl overflow-hidden mb-3 border border-white/20 bg-black/20 p-1 flex items-center justify-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imageSrc}
          alt={`${name} Sensor`}
          className="w-full h-full object-cover rounded-lg"
          onError={(e) => {
            // fallback icon if image isn't found
            (e.target as HTMLElement).style.display = "none";
          }}
        />
      </div>

      <div className="flex items-center gap-2 mb-1">
        <span
          aria-hidden="true"
          className="w-2.5 h-2.5 rounded-full"
          style={{ backgroundColor: dotColor }}
        />
        <span className="font-black text-sm font-mono text-white tracking-wider">
          {name}
        </span>
      </div>

      {hasExplicitValue ? (
        <div className="flex flex-col items-center">
          <div className="flex items-baseline gap-1">
            <span
              className={`text-base font-black font-mono ${
                isLastValid ? "text-white/45" : "text-white"
              }`}
            >
              {displayVal}
            </span>
            {unit && (
              <span
                className={`text-xs font-mono font-semibold uppercase ${
                  isLastValid ? "opacity-50" : ""
                }`}
                style={{ color: unitColor }}
              >
                {unit}
              </span>
            )}
          </div>
          {compound && (
            <span className="text-[10px] font-mono text-white/60 tracking-wider">
              {compound}
            </span>
          )}
          {isLastValid && lastValidLabel && (
            <span className="text-[9px] font-mono text-white/50 tracking-wider mt-0.5">
              {lastValidLabel}
            </span>
          )}
          {renderQualityBadge()}
        </div>
      ) : (
        <div className="flex flex-col items-center">
          <span
            className="text-[11px] font-mono font-semibold uppercase tracking-wide"
            style={{ color: unitColor }}
          >
            {compound}
          </span>
          {renderQualityBadge()}
        </div>
      )}
    </div>
  );
}

