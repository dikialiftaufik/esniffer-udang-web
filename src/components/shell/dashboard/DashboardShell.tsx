"use client";

import { useEffect } from "react";
import { useI18n } from "../../../client/i18n/I18nProvider";
import { useHydrated } from "../../../client/useHydrated";
import DashboardHeader from "./DashboardHeader";
import { applyThemeAttribute } from "./theme-boot";
import { useTheme } from "./useTheme";

/**
 * Kerangka dashboard v2: cakupan token `.v2` (tema dari `<html data-v2-theme>`), tautan lewati ke
 * konten, navbar, dan konten. Tanpa footer. Lebar maksimum 1920 px, padding
 * `16px 32px 40px` (sisi 16 px di layar sempit).
 */
export default function DashboardShell({
  fontClassName,
  children,
}: {
  fontClassName: string;
  children: React.ReactNode;
}) {
  const { t } = useI18n();
  const { theme } = useTheme();
  const hydrated = useHydrated();
  // Jaring pengaman: samakan atribut <html> dengan pilihan tersimpan. Skrip
  // pra-paint dan setTheme sudah menulisnya; efek ini dilewati selama hidrasi,
  // karena nilai `theme` saat itu masih "light" dari server dan akan menghapus
  // atribut gelap sesaat (kilatan terang satu frame).
  useEffect(() => {
    if (hydrated) applyThemeAttribute(document.documentElement, theme);
  }, [hydrated, theme]);

  return (
    <div className={`v2 ${fontClassName} flex min-h-dvh flex-col`}>
      <div className="relative mx-auto box-border flex w-full max-w-[1920px] flex-1 flex-col gap-4 px-4 pb-10 pt-4 md:px-8">
        <a
          href="#konten-utama"
          className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-[var(--navontx)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--nav)]"
        >
          {t("nav.skipToContent")}
        </a>
        <DashboardHeader />
        <main id="konten-utama" tabIndex={-1} className="flex w-full flex-1 flex-col gap-4 outline-none">
          {children}
        </main>
      </div>
    </div>
  );
}
