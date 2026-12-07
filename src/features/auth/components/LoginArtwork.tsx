import type { CSSProperties } from "react";
import styles from "./login-motion.module.css";

/** Sama dengan kondisi tampil kolom ilustrasi di LoginPage. */
const DESKTOP_MEDIA = "(min-width: 1024px) and (orientation: landscape)";
const BLANK_GIF =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

/** Titik awal di nampan udang (persen dari gambar); semua menuju alat. */
const INTAKE = { x: 41.5, y: 57 };
const SCENTS = [
  { x: 22, y: 64, delay: 0 },
  { x: 27, y: 62.5, delay: 1.7 },
  { x: 33, y: 65, delay: 0.8 },
  { x: 38, y: 63, delay: 2.9 },
  { x: 45, y: 64.5, delay: 2.2 },
  { x: 30, y: 66.5, delay: 3.6 },
  { x: 42, y: 66, delay: 4.1 },
];

/**
 * Ilustrasi dekoratif, hanya desktop. `<picture>` membuat ponsel tidak
 * mengunduh gambarnya sama sekali, bukan sekadar menyembunyikannya.
 */
export function LoginArtwork() {
  return (
    <div
      aria-hidden="true"
      className={`absolute inset-0 overflow-hidden ${styles.viewport}`}
    >
      <div className={styles.stage}>
        <picture>
          <source media={DESKTOP_MEDIA} srcSet="/login-illustration.webp" />
          <img
            src={BLANK_GIF}
            alt=""
            width={1280}
            height={1714}
            fetchPriority="high"
            className="h-full w-full"
          />
        </picture>
        {SCENTS.map(({ x, y, delay }) => (
          <span
            key={`${x}-${y}`}
            className={styles.scent}
            style={
              {
                left: `${x}%`,
                top: `${y}%`,
                "--dx": `${INTAKE.x - x}cqw`,
                "--dy": `${INTAKE.y - y}cqh`,
                "--delay": `${delay}s`,
              } as CSSProperties
            }
          />
        ))}
      </div>
    </div>
  );
}
