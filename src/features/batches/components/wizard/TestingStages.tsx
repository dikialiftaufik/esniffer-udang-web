"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { errorText } from "../../../../client/i18n/error-text.ts";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { BUTTON } from "../../../../components/ui/controls";
import type { WizardTesting } from "../../hooks/useWizardTesting.ts";
import StageActions from "./StageActions";
import StageLegend from "./StageLegend";
import TestStage from "./TestStage";
import { ERROR, NOTE } from "./styles.ts";

/** Kolom utama dan samping untuk tahap 4 (`step` 3) dan 5 (`step` 4). */
export default function TestingStages({
  batchId,
  step,
  testing,
  onStep,
}: {
  batchId: string;
  step: number;
  testing: WizardTesting;
  onStep: (step: number) => void;
}) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [locked, setLocked] = useState<number | null>(null);
  const group = testing.groupFor(step === 4 ? "cold" : "room_temp");
  const prep = group && testing.prepFor(group);
  const detail = `/batches/${encodeURIComponent(batchId)}`;
  const reason =
    locked === step && prep && !prep.sessionEnabled ? t("wizard.test.locked") : (testing.formError ?? undefined);

  const next = async () => {
    if (!group) return;
    const result = await testing.submit(group);
    if (result === "locked") {
      setLocked(step);
      const target = prep?.chamber !== "done" ? "chamberId" : prep.calib1 !== "done" ? "calibration-1" : "calibration-2";
      requestAnimationFrame(() => document.getElementById(target)?.focus());
      return;
    }
    if (result !== "saved") return;
    if (step === 3) onStep(4);
    else router.push(detail);
  };

  return (
    <>
      <div className="flex min-w-0 flex-col gap-3">
        {testing.loadError && (
          <div role="alert" className={`${NOTE} flex flex-wrap items-center gap-2`}>
            <span className={ERROR}>{errorText(locale, testing.loadError)}</span>
            <button type="button" className={BUTTON} onClick={testing.reload}>
              {t("nav.retry")}
            </button>
          </div>
        )}
        {group ? (
          <TestStage testing={testing} group={group} />
        ) : (
          !testing.loadError && <p role="status" className={NOTE}>{t("batchList.loading")}</p>
        )}
      </div>
      <aside className="flex flex-col gap-4">
        <StageActions
          primaryLabel={t(step === 4 ? "wizard.finish" : "wizard.next")}
          onPrimary={() => void next()}
          busy={testing.saving}
          hint={t("wizard.remaining", { count: 5 - step })}
          reason={reason}
          onBack={step === 4 ? () => onStep(3) : undefined}
        />
        <Link href={detail} className={`${BUTTON} w-full`}>
          {t("wizard.later")}
        </Link>
        <StageLegend />
      </aside>
    </>
  );
}
