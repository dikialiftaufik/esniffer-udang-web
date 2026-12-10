"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import { translate, type Locale, type MessageKey } from "./translate.ts";

const STORAGE_KEY = "esniffer.locale";

interface I18nContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: MessageKey, params?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

// Pilihan di tab ini; tetap berlaku walau localStorage diblokir.
let chosen: Locale | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function readLocale(): Locale {
  if (chosen) return chosen;
  try {
    return localStorage.getItem(STORAGE_KEY) === "en" ? "en" : "id";
  } catch {
    return "id";
  }
}

function setLocale(locale: Locale) {
  chosen = locale;
  try {
    localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    // Tanpa localStorage: bahasa tetap terpakai di sesi ini, hanya tidak diingat.
  }
  for (const listener of listeners) listener();
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  // Server selalu merender `id`; pilihan tersimpan dipakai setelah hidrasi.
  const locale = useSyncExternalStore(subscribe, readLocale, () => "id" as const);

  useEffect(() => {
    document.documentElement.lang = locale;
    // Halaman di luar provider tetap berbahasa Indonesia.
    return () => {
      document.documentElement.lang = "id";
    };
  }, [locale]);

  const t = useCallback<I18nContextValue["t"]>(
    (key, params) => translate(locale, key, params),
    [locale],
  );
  const value = useMemo(() => ({ locale, setLocale, t }), [locale, t]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n harus dipakai di dalam I18nProvider");
  return value;
}
