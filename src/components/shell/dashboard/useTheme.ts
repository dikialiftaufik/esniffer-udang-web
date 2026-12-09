"use client";

import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark";

const STORAGE_KEY = "esniffer.theme";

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
  for (const listener of listeners) listener();
}

/**
 * Tema dashboard v2, disimpan di `localStorage` kunci `esniffer.theme`.
 * Server selalu merender terang; pilihan tersimpan dipakai setelah hidrasi.
 */
export function useTheme(): { theme: Theme; setTheme: (theme: Theme) => void } {
  const theme = useSyncExternalStore(subscribe, readTheme, () => "light" as const);
  return { theme, setTheme };
}
