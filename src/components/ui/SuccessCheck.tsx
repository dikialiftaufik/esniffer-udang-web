/** Centang berhasil: lingkaran muncul lalu garisnya digambar (kelas `success-*` di globals.css). */
export default function SuccessCheck({
  size = "lg",
  tone = "bg-[var(--infobg)] text-[var(--infotx)]",
}: {
  size?: "sm" | "lg";
  tone?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`success-pop flex shrink-0 items-center justify-center rounded-full ${size === "lg" ? "h-12 w-12" : "h-6 w-6"} ${tone}`}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={size === "lg" ? "h-6 w-6" : "h-4 w-4"}
      >
        <path className="success-draw" pathLength={1} d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    </span>
  );
}
