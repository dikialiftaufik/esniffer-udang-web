"use client";

import { useI18n } from "../../../../client/i18n/I18nProvider";
import { Icon } from "../../../../components/shell/dashboard/icons";
import { BUTTON, CONTROL_ICON, SEGMENT_BUTTON, SEGMENT_GROUP } from "../../../../components/ui/controls";
import DateTimePicker from "../../../../components/ui/DateTimePicker";
import type { DataCheck } from "../../hooks/useWizardTesting.ts";
import type { TestForm } from "../../model/wizard-testing.ts";
import { GRID, HINT, INPUT, LABEL, NOTE, SUBTITLE } from "./styles.ts";

export default function CaptureSection({
  form,
  dataCheck,
  onChange,
  onCheck,
}: {
  form: TestForm;
  dataCheck: DataCheck;
  onChange: (patch: Partial<TestForm>) => void;
  onCheck: () => void;
}) {
  const { t } = useI18n();
  const range = form.captureMode === "time_range";
  return (
    <div className="flex flex-col gap-3">
      <h3 className={SUBTITLE}>{t("wizard.capture.title")}</h3>
      <div className={GRID}>
        <div className="flex min-w-0 flex-col gap-2">
          <span id="capture-mode" className={LABEL}>{t("wizard.capture.mode")}</span>
          <div role="group" aria-labelledby="capture-mode" className={`${SEGMENT_GROUP} w-full`}>
            {(["live", "time_range"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={form.captureMode === mode}
                onClick={() => onChange({ captureMode: mode })}
                className={`${SEGMENT_BUTTON} min-w-0 flex-1 justify-center`}
              >
                <Icon name={mode === "live" ? "play" : "clock"} size={CONTROL_ICON} />
                <span className="whitespace-normal text-left leading-4">{t(mode === "live" ? "wizard.capture.live" : "wizard.capture.range")}</span>
              </button>
            ))}
          </div>
        </div>
        <label className="flex min-w-0 flex-col gap-2" htmlFor="durationMinutes">
          <span className={LABEL}>
            {t("wizard.capture.duration")}
            <span aria-hidden="true" className="text-[var(--danger)]"> *</span>
          </span>
          <input
            id="durationMinutes"
            type="number"
            inputMode="numeric"
            value={form.durationMinutes}
            onChange={(e) => onChange({ durationMinutes: e.target.value })}
            className={INPUT}
          />
          <span className={HINT}>{t("wizard.capture.durationHint")}</span>
        </label>
        {range && (
          <>
            <div className="flex min-w-0 flex-col gap-2">
              <label id="startTimeWib-label" htmlFor="startTimeWib" className={LABEL}>{t("wizard.capture.start")}</label>
              <DateTimePicker
                id="startTimeWib"
                labelledBy="startTimeWib-label"
                value={form.startTimeWib}
                onChange={(startTimeWib) => onChange({ startTimeWib })}
              />
            </div>
            <div className="flex flex-col justify-end gap-2">
              <button type="button" onClick={onCheck} disabled={dataCheck === "checking"} className={BUTTON}>
                <Icon name="search" size={CONTROL_ICON} />
                {t("wizard.capture.check")}
              </button>
              {dataCheck && (
                <p role="status" className={HINT}>{t(`wizard.capture.${dataCheck}`)}</p>
              )}
            </div>
          </>
        )}
      </div>
      <p className={NOTE}>{t(range ? "wizard.capture.rangeNote" : "wizard.capture.liveNote")}</p>
    </div>
  );
}
