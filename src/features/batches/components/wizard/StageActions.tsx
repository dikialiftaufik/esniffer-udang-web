"use client";

import { errorText } from "../../../../client/i18n/error-text.ts";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { Icon } from "../../../../components/shell/dashboard/icons";
import { BUTTON, BUTTON_ACTION, CONTROL_ICON } from "../../../../components/ui/controls";
import { ERROR, HINT, PANEL } from "./styles.ts";

export default function StageActions({
  primaryLabel,
  formId,
  onPrimary,
  busy,
  hint,
  reason,
  onBack,
}: {
  primaryLabel: string;
  /** Tombol utama mengirim form ini; tanpa itu memanggil `onPrimary`. */
  formId?: string;
  onPrimary?: () => void;
  busy?: boolean;
  hint: string;
  /** Alasan belum bisa lanjut, muncul setelah tombol utama ditekan. */
  reason?: string;
  onBack?: () => void;
}) {
  const { t, locale } = useI18n();
  return (
    <div className={PANEL}>
      <button
        type={formId ? "submit" : "button"}
        form={formId}
        onClick={onPrimary}
        disabled={busy}
        aria-describedby={reason ? "stage-reason" : undefined}
        className={`${BUTTON_ACTION} w-full`}
      >
        {busy ? t("wizard.saving") : primaryLabel}
        <Icon name="arrowRight" size={CONTROL_ICON} />
      </button>
      {onBack && (
        <button type="button" onClick={onBack} disabled={busy} className={`${BUTTON} w-full`}>
          <Icon name="arrowLeft" size={CONTROL_ICON} />
          {t("wizard.back")}
        </button>
      )}
      {reason && (
        <p id="stage-reason" role="alert" className={ERROR}>
          {errorText(locale, reason)}
        </p>
      )}
      <p className={HINT}>{hint}</p>
    </div>
  );
}
