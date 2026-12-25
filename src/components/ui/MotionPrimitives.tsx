"use client";

import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import type { ReactNode } from "react";

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

/**
 * Pembungkus halaman v2 dengan transisi masuk halus (`opacity` + `transform`)
 * dan menghormati preferensi `prefers-reduced-motion` pengguna.
 */
export function PageMotion({
  children,
  className = "flex flex-col gap-4",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: EASE_OUT }}
        className={className}
      >
        {children}
      </motion.div>
    </MotionConfig>
  );
}

/**
 * Kartu bagian dengan kemunculan berurutan singkat (hanya `opacity` & `translateY`).
 */
export function SectionMotion({
  children,
  className,
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, delay: Math.min(delay, 0.18), ease: EASE_OUT }}
      className={className}
    >
      {children}
    </motion.section>
  );
}

/**
 * Kartu daftar interaktif dengan reflow halus saat tab disaring dan angkat 2 px
 * saat diarahkan kursor.
 */
export function CardMotion({
  children,
  className,
  index = 0,
}: {
  children: ReactNode;
  className?: string;
  index?: number;
}) {
  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      whileHover={{ y: -2 }}
      transition={{
        duration: 0.2,
        delay: Math.min(index * 0.03, 0.15),
        ease: EASE_OUT,
      }}
      className={className}
    >
      {children}
    </motion.article>
  );
}

/**
 * Transisi konten antar mode (mis. Alat baru / Alat terdaftar / Lewati).
 */
export function PanelMotion({
  panelKey,
  children,
  className,
}: {
  panelKey: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={panelKey}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -4 }}
        transition={{ duration: 0.16, ease: EASE_OUT }}
        className={className}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

/**
 * Indikator aktif yang meluncur halus antar tab atau segmen.
 */
export function ActivePill({
  layoutId,
  className,
}: {
  layoutId: string;
  className: string;
}) {
  return (
    <motion.span
      layoutId={layoutId}
      aria-hidden="true"
      transition={{ type: "spring", stiffness: 460, damping: 36, mass: 0.8 }}
      className={className}
    />
  );
}
