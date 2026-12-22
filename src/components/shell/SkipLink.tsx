"use client";

import { useI18n } from "../../client/i18n/I18nProvider";

export default function SkipLink() {
  const { t } = useI18n();
  return (
    <a
      href="#konten-utama"
      className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-cyan-600 focus:text-white focus:font-mono focus:text-xs"
    >
      {t("detail.shell.skip")}
    </a>
  );
}
