"use client";

import { errorText } from "../../../../client/i18n/error-text.ts";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { Icon } from "../../../../components/shell/dashboard/icons";
import { CONTROL_ICON } from "../../../../components/ui/controls";
import { calibrationStepRemainingMs, formatCalibrationCountdown } from "../../../../shared/calibration/calibration.ts";
import type { WizardTesting } from "../../hooks/useWizardTesting.ts";
import { existingSession } from "../../model/wizard-testing.ts";
import type { GroupItem } from "../../model/view-types.ts";
import CalibrationStep from "./CalibrationStep";
import CaptureSection from "./CaptureSection";
import ChamberStep from "./ChamberStep";
import MeasurementRows from "./MeasurementRows";
import SessionSummary from "./SessionSummary";
import { CARD, ERROR, HINT, NOTE, SUBTITLE, TITLE } from "./styles.ts";

/** Tahap 4/5: ruang deteksi → kalibrasi 1 → kalibrasi 2 → sesi dan hasil. */
export default function TestStage({ testing, group }: { testing: WizardTesting; group: GroupItem }) {
  const { t, locale } = useI18n();
  const cold = group.storageCondition === "cold";
  const session = existingSession(group);
  const prep = testing.prepFor(group);
  const form = testing.formFor(group);
  const { calibration } = testing;
  const run = calibration.calibRun[group.groupId] ?? null;
  const cards = [prep.calib1, prep.calib2].map((state, i) => ({
    state,
    minutes: calibration.calibMinsFor(group, i),
    remaining: formatCalibrationCountdown(calibrationStepRemainingMs(run, i, calibration.nowMs)),
    onMinutes: (value: string) => calibration.setCalibStepMins(group, i, value),
    onStart: () => void calibration.handleNextCalibrationStep(group, i),
    onRestart: () => void calibration.resetCalibration(group),
  }));
  return (
    <>
      <div className={CARD}>
        <div className="flex flex-col gap-1">
          <h2 className={TITLE}>{t(cold ? "wizard.stage.coldTest" : "wizard.stage.roomTest")}</h2>
          <p className={HINT}>{t("wizard.test.desc")}</p>
        </div>
        {testing.error && <p role="alert" className={ERROR}>{errorText(locale, testing.error)}</p>}
        {session ? (
          <SessionSummary session={session} />
        ) : (
          <>
            <h3 className={SUBTITLE}>{t("wizard.test.prep")}</h3>
            <ChamberStep
              key={group.groupId}
              chambers={testing.chambers}
              value={group.chamberId ?? ""}
              device={testing.devices.find((d) => d.chamberId === group.chamberId && group.chamberId)?.mqttDeviceId ?? null}
              needsConfirm={Boolean(run)}
              onChoose={(chamberId) => void testing.chooseChamber(group, chamberId)}
            />
            <fieldset disabled={prep.chamber !== "done"} className="m-0 min-w-0 border-0 p-0">
              <CalibrationStep cards={cards} busy={calibration.calibBusy === group.groupId} />
            </fieldset>
            {!prep.sessionEnabled && (
              <p className={`${NOTE} flex items-center gap-2`}>
                <Icon name="lock" size={CONTROL_ICON} />
                {t("wizard.test.locked")}
              </p>
            )}
            <fieldset disabled={!prep.sessionEnabled} className="m-0 min-w-0 border-0 p-0">
              <CaptureSection
                form={form}
                dataCheck={testing.dataCheck}
                onChange={(patch) => testing.changeForm(group, () => patch)}
                onCheck={() => void testing.checkData(group)}
              />
            </fieldset>
          </>
        )}
      </div>
      {!session && (
        <fieldset disabled={!prep.sessionEnabled} className={`${CARD} m-0 min-w-0`}>
          <legend className="sr-only">{t("wizard.measure.title")}</legend>
          <MeasurementRows form={form} cold={cold} onChange={(patch) => testing.changeForm(group, patch)} />
        </fieldset>
      )}
    </>
  );
}
