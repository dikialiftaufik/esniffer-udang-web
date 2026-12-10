"use client";

import { useSyncExternalStore } from "react";
import { applyThemeAttribute, THEME_STORAGE_KEY } from "./theme-boot";

export type Theme = "light" | "dark";

const STORAGE_KEY = THEME_STORAGE_KEY;

// Pilihan di tab ini; tetap berlaku walau localStorage diblokir.
let chosen: Theme | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function readTheme(): Theme {
  if (chosen) return chosen;
  try {
    return localStorage.getItem(STORAGE_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function setTheme(theme: Theme) {
  chosen = theme;
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Tanpa localStorage: tema tetap terpakai di sesi ini, hanya tidak diingat.
  }
  applyThemeAttribute(document.documentElement, theme);
  for (const listener of listeners) listener();
}

/**
 * Tema dashboard v2, disimpan di `localStorage` kunci `esniffer.theme`.
 * Warna dipilih CSS dari atribut `<html data-v2-theme>` yang ditulis skrip
 * pra-paint (`theme-boot.ts`) dan `setTheme`, jadi tidak menunggu hidrasi.
 * Nilai hook ini (ikon/label tombol) tetap "light" di server dan saat hidrasi,
 * lalu pilihan tersimpan setelahnya.
 */
export function useTheme(): { theme: Theme; setTheme: (theme: Theme) => void } {
  const theme = useSyncExternalStore(subscribe, readTheme, () => "light" as const);
  return { theme, setTheme };
}
