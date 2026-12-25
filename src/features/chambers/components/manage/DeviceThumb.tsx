/**
 * Ikon miniatur unit perangkat E-Sniffer (dekoratif, mengikuti token tema v2).
 */
export default function DeviceThumb({ className = "h-10 w-10" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-xl border border-[var(--bd)] bg-[var(--st)] text-[var(--tx)] ${className}`}
    >
      <svg
        width={24}
        height={24}
        viewBox="0 0 24 24"
        fill="none"
        className="shrink-0"
      >
        <rect
          x="3"
          y="7"
          width="18"
          height="11"
          rx="2.5"
          fill="var(--nav)"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        <path
          d="M6.5 11.5h6.5M6.5 14.5h4"
          stroke="var(--mu)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <circle cx="16.5" cy="12.5" r="1.5" fill="var(--navontx)" />
        <path
          d="M8 7V5.5a1.5 1.5 0 0 1 1.5-1.5h5A1.5 1.5 0 0 1 16 5.5V7"
          stroke="currentColor"
          strokeWidth="1.5"
        />
      </svg>
    </span>
  );
}
