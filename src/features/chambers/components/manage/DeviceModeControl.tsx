"use client";

import { ActivePill } from "../../../../components/ui/MotionPrimitives";

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

/**
 * Pemilih mode 3-opsi beranimasi halus (dipakai di Tambah & Edit Ruang Deteksi).
 */
export default function DeviceModeControl<T extends string>({
  layoutId,
  ariaLabel,
  value,
  options,
  onChange,
}: {
  layoutId: string;
  ariaLabel: string;
  value: T;
  options: ReadonlyArray<SegmentOption<T>>;
  onChange: (next: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="grid grid-cols-1 gap-1 rounded-xl border border-[var(--bd)] bg-[var(--st)] p-1 md:grid-cols-3"
    >
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(opt.value)}
            className={`relative z-0 inline-flex h-10 cursor-pointer items-center justify-center rounded-lg px-3 text-sm font-semibold leading-5 transition-colors ${
              selected
                ? "text-[var(--nav)]"
                : "text-[var(--mu)] hover:text-[var(--tx)]"
            }`}
          >
            {selected && (
              <ActivePill
                layoutId={layoutId}
                className="absolute inset-0 -z-10 rounded-lg bg-[var(--navontx)]"
              />
            )}
            <span className="truncate">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
