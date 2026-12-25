"use client";

import { useI18n } from "../../../client/i18n/I18nProvider";
import { BUTTON, BUTTON_ACTION } from "../../../components/ui/controls";
import { SectionMotion } from "../../../components/ui/MotionPrimitives";
import {
  SECTION_TITLE,
  SUMMARY_CARD,
} from "../../../components/ui/form-styles";

export interface ProfileSummaryCardProps {
  fullName: string;
  email: string;
  roleLabel: string;
  isSaving: boolean;
  onCancel: () => void;
}

/** Kartu samping "Ringkasan akun" beserta tombol Simpan perubahan & Batal. */
export default function ProfileSummaryCard({
  fullName,
  email,
  roleLabel,
  isSaving,
  onCancel,
}: ProfileSummaryCardProps) {
  const { t } = useI18n();

  return (
    <SectionMotion delay={0.08} className={`${SUMMARY_CARD} xl:sticky xl:top-4`}>
      <h2 className={SECTION_TITLE}>{t("profile.summaryTitle")}</h2>

      <dl className="m-0 flex flex-col gap-3 text-sm leading-5">
        <div className="flex items-baseline justify-between gap-4">
          <dt className="shrink-0 text-[var(--mu)]">{t("profile.fullName")}</dt>
          <dd className="m-0 min-w-0 truncate text-right font-semibold text-[var(--tx)]">
            {fullName.trim() || "—"}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt className="shrink-0 text-[var(--mu)]">{t("profile.email")}</dt>
          <dd className="m-0 min-w-0 truncate text-right font-semibold text-[var(--tx)]">
            {email}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt className="shrink-0 text-[var(--mu)]">{t("profile.role")}</dt>
          <dd className="m-0 min-w-0 truncate text-right font-semibold text-[var(--tx)]">
            {roleLabel}
          </dd>
        </div>
      </dl>

      <div className="flex flex-col gap-2 border-t border-[var(--bd)] pt-4">
        <button
          type="submit"
          disabled={isSaving}
          className={`${BUTTON_ACTION} w-full`}
        >
          {isSaving ? t("profile.saving") : t("profile.save")}
        </button>
        <button
          type="button"
          disabled={isSaving}
          onClick={onCancel}
          className={`${BUTTON} w-full`}
        >
          {t("profile.cancel")}
        </button>
      </div>
    </SectionMotion>
  );
}
