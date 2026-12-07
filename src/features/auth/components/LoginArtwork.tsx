"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./login-motion.module.css";

/** Sama dengan kondisi tampil lapisan ilustrasi di LoginPage. */
const DESKTOP_MEDIA = "(min-width: 1024px) and (orientation: landscape)";
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const BLANK_GIF =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

/** Nama berversi: naikkan versinya (`v2` → `v3`) bila isi berkas berubah, karena cache-nya immutable. */
const MEDIA = {
  poster: "/media/login-scene.v2-poster.webp",
  webm: "/media/login-scene.v2.webm",
  mp4: "/media/login-scene.v2.mp4",
};

type NetworkInformation = { saveData?: boolean };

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
    const connection = (navigator as Navigator & { connection?: NetworkInformation })
      .connection;
    const update = () =>
      setShouldPlay(desktop.matches && !reduced.matches && !connection?.saveData);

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
 * Video loop tanpa suara. Hanya dipasang saat `shouldPlay`, jadi state
 * `playing` otomatis kembali ke awal setiap kali komponen dipasang ulang.
 */
function LoginVideo() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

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
      poster={MEDIA.poster}
      width={1280}
      height={720}
      autoPlay
      muted
      loop
      playsInline
      preload="auto"
      disablePictureInPicture
      disableRemotePlayback
      onPlaying={() => setPlaying(true)}
    >
      <source src={MEDIA.webm} type='video/webm; codecs="vp9"' />
      <source src={MEDIA.mp4} type="video/mp4" />
    </video>
  );
}

/** Ilustrasi dekoratif: poster WebP ringan, lalu video loop tanpa suara di atasnya. */
export function LoginArtwork() {
  const shouldPlay = useShouldPlay();

  return (
    <div aria-hidden="true" className={`absolute inset-0 overflow-hidden ${styles.scene}`}>
      <picture>
        <source media={DESKTOP_MEDIA} srcSet={MEDIA.poster} />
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

      {shouldPlay && <LoginVideo />}
    </div>
  );
}
