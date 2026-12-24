"use client";

import { useI18n } from "../../../../client/i18n/I18nProvider";
import { Icon } from "../../../../components/shell/dashboard/icons";
import { BUTTON_ACTION, CONTROL_ICON } from "../../../../components/ui/controls";
import { formatCalibrationCountdown } from "../../../../shared/calibration/calibration.ts";
import { stageRemainingMs } from "../../model/detail-view.ts";
import type { SessionItem } from "../../model/view-types.ts";
import { HINT, LABEL, PANEL, SUBTITLE } from "../wizard/styles.ts";

/** Tahap yang sedang merekam: hitung mundur, konfirmasi pembersihan, "Selesaikan". */
export default function RunningStageCard({
  session,
  stageNo,
  nowMs,
  isAdmin,
  busy,
  cleaned,
  onCleaned,
  onComplete,
}: {
  session: SessionItem;
  stageNo: number;
  nowMs: number;
  isAdmin: boolean;
  busy: boolean;
  cleaned: boolean;
  onCleaned: (value: boolean) => void;
  onComplete: () => void;
}) {
  const { t } = useI18n();
  return (
    <section className={PANEL}>
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-[var(--navontx)] motion-safe:animate-pulse" />
        <h3 className={SUBTITLE}>{t("detail.test.running", { n: stageNo, code: session.timepointCode })}</h3>
      </div>
      <p className={HINT}>{t("detail.test.remaining")}</p>
      <p role="timer" className="v2-mono m-0 text-2xl font-bold leading-8 text-[var(--tx)]">
        {formatCalibrationCountdown(stageRemainingMs(session, nowMs))}
      </p>
      {isAdmin && (
        <>
          <label className={`${LABEL} flex cursor-pointer items-center gap-2`}>
            <input type="checkbox" className="ui-checkbox" checked={cleaned} onChange={(e) => onCleaned(e.target.checked)} />
            {t("detail.test.cleaned")}
          </label>
          <button type="button" onClick={onComplete} disabled={busy || !cleaned} className={`${BUTTON_ACTION} w-full`}>
            <Icon name="check" size={CONTROL_ICON} />
            {t("detail.test.finish")}
          </button>
          {!cleaned && <p className={HINT}>{t("detail.stage.cleanFirst")}</p>}
        </>
      )}
    </section>
  );
}
