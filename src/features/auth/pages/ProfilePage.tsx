"use client";

import { useI18n } from "../../../client/i18n/I18nProvider";

/**
 * Halaman Edit profil (dibuka dari menu avatar). Isinya dibuat pada tahap
 * pengembangan berikutnya; sementara hanya judul dan keterangan itu.
 */
export default function ProfilePage() {
  const { t } = useI18n();
  return (
    <>
      <h1 className="m-0 text-2xl font-bold leading-8 text-[var(--tx)]">{t("profile.title")}</h1>
      <p className="m-0 text-sm leading-5 text-[var(--mu)]">{t("profile.soon")}</p>
    </>
  );
}
