"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import styles from "./login-motion.module.css";

/** Sama dengan kondisi tampil lapisan ilustrasi di LoginPage. */
const DESKTOP_MEDIA = "(min-width: 1024px) and (orientation: landscape)";
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const BLANK_GIF =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

/**
 * Nama berversi: naikkan versinya (`v3` → `v4`) bila isi berkas berubah, karena
 * cache-nya immutable. Aset dibuat dengan scripts/media/encode-login-scene.mjs.
 */
const VERSION = "v3";
const ASPECT = 16 / 9;

type Height = 720 | 1080;

/** Lebar sumber tiap varian; 1080p hanya diambil bila 720p harus diperbesar >10%. */
const WIDTH: Record<Height, number> = { 720: 1280, 1080: 1920 };
const UPSCALE_TOLERANCE = 1.1;

/**
 * Codec AV1 ditulis lengkap (profil, level, bit depth) supaya browser tanpa
 * dekoder AV1 melewatinya tanpa mengunduh, lalu turun ke VP9, lalu H.264.
 */
const AV1_CODEC: Record<Height, string> = { 720: "av01.0.05M.08", 1080: "av01.0.08M.08" };

function media(height: Height) {
  const base = `/media/login-scene.${VERSION}-${height}`;
  return {
    poster: `${base}-poster.webp`,
    sources: [
      { src: `${base}-av1.mp4`, type: `video/mp4; codecs="${AV1_CODEC[height]}"` },
      { src: `${base}.webm`, type: 'video/webm; codecs="vp9"' },
      { src: `${base}.mp4`, type: "video/mp4" },
    ],
  };
}

const POSTER_SRCSET = ([720, 1080] as const)
  .map((h) => `${media(h).poster} ${WIDTH[h]}w`)
  .join(", ");

type NetworkInformation = { saveData?: boolean; effectiveType?: string };

function connection() {
  return (navigator as Navigator & { connection?: NetworkInformation }).connection;
}

/**
 * Video hanya dipasang bila layar desktop landscape, pengguna tidak meminta
 * reduced-motion, dan tidak dalam mode hemat data. Selain itu yang tampil
 * hanyalah poster diam (dan ponsel tidak mengunduh apa pun).
 */
function useShouldPlay() {
  const [shouldPlay, setShouldPlay] = useState(false);

  useEffect(() => {
    const desktop = window.matchMedia(DESKTOP_MEDIA);
    const reduced = window.matchMedia(REDUCED_MOTION);
    const update = () =>
      setShouldPlay(desktop.matches && !reduced.matches && !connection()?.saveData);

    // Tunggu halaman selesai dimuat supaya video tidak berebut bandwidth
    // dengan JS formulir dan poster (LCP).
    let idle = 0;
    const start = () => {
      idle = window.requestIdleCallback
        ? window.requestIdleCallback(update, { timeout: 2000 })
        : window.setTimeout(update, 200);
    };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });

    desktop.addEventListener("change", update);
    reduced.addEventListener("change", update);
    return () => {
      window.removeEventListener("load", start);
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle);
      window.clearTimeout(idle);
      desktop.removeEventListener("change", update);
      reduced.removeEventListener("change", update);
    };
  }, []);

  return shouldPlay;
}

/**
 * Pilih resolusi dari piksel fisik yang benar-benar dibutuhkan area adegan:
 * ukuran kontainer (setelah `object-cover`) × devicePixelRatio. Zoom browser
 * menaikkan devicePixelRatio, jadi ikut terhitung. Hanya naik, tidak pernah
 * turun, agar video tidak diunduh ulang saat jendela diperkecil.
 */
function useVideoHeight(containerRef: RefObject<HTMLElement | null>) {
  const [height, setHeight] = useState<Height>(720);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const slowNetwork = /(^|-)2g$|^3g$/.test(connection()?.effectiveType ?? "");
    if (slowNetwork) return;

    const measure = () => {
      const { width, height: boxHeight } = container.getBoundingClientRect();
      const needed = Math.max(width, boxHeight * ASPECT) * window.devicePixelRatio;
      if (needed > WIDTH[720] * UPSCALE_TOLERANCE) setHeight(1080);
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    // Zoom browser mengubah devicePixelRatio tanpa selalu mengubah ukuran kontainer.
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [containerRef]);

  return height;
}

/**
 * Video loop tanpa suara. Di-`key` dengan resolusinya, jadi naik ke 1080p
 * memasang elemen baru yang memudar masuk setelah benar-benar berputar.
 */
function LoginVideo({ height }: { height: Height }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const { poster, sources } = media(height);

  // Jeda saat tab tidak terlihat; hemat CPU dan baterai.
  useEffect(() => {
    const onVisibility = () => {
      const video = videoRef.current;
      if (!video) return;
      if (document.hidden) video.pause();
      else void video.play().catch(() => {});
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  return (
    <video
      ref={videoRef}
      className={`absolute inset-0 h-full w-full object-cover object-[58%_50%] ${styles.video}`}
      data-playing={playing}
      poster={poster}
      width={WIDTH[height]}
      height={height}
      autoPlay
      muted
      loop
      playsInline
      preload="auto"
      disablePictureInPicture
      disableRemotePlayback
      onPlaying={() => setPlaying(true)}
    >
      {sources.map((source) => (
        <source key={source.src} src={source.src} type={source.type} />
      ))}
    </video>
  );
}

/** Ilustrasi dekoratif: poster WebP ringan, lalu video loop tanpa suara di atasnya. */
export function LoginArtwork() {
  const containerRef = useRef<HTMLDivElement>(null);
  const shouldPlay = useShouldPlay();
  const height = useVideoHeight(containerRef);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`absolute inset-0 overflow-hidden ${styles.scene}`}
    >
      <picture>
        <source media={DESKTOP_MEDIA} srcSet={POSTER_SRCSET} sizes="80vw" />
        <img
          src={BLANK_GIF}
          alt=""
          width={1280}
          height={720}
          fetchPriority="high"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover object-[58%_50%]"
        />
      </picture>

      {shouldPlay && <LoginVideo key={height} height={height} />}
    </div>
  );
}
