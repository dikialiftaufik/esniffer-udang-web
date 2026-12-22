"use client";

import { useI18n } from "../../../client/i18n/I18nProvider";
import { errorText } from "../../../client/i18n/error-text.ts";
import {
  CALIBRATION_MAX_MINS,
  CALIBRATION_MIN_MINS,
  CALIBRATION_STEPS,
  calibrationStepRemainingMs,
  calibrationStepState,
  formatCalibrationCountdown,
  type CalibrationRun,
  type CalibrationWire,
} from "../../../shared/calibration/calibration.ts";
import type { GroupItem } from "../model/view-types.ts";
interface Props {
  calibRunOf: CalibrationRun | null;
  nowMs: number;
  g: GroupItem;
  calibMinsFor: (g: GroupItem, index: number) => string;
  setCalibStepMins: (g: GroupItem, index: number, value: string) => void;
  handleStartCalibration: (g: GroupItem) => Promise<void>;
  handleNextCalibrationStep: (g: GroupItem, index: number) => Promise<void>;
  busy: boolean;
  calibBusy: string | null;
  calibMetaText: (wire: CalibrationWire | null) => string | null;
  calibWire: Record<string, CalibrationWire | null>;
  calibDoneNow: boolean;
  calibDoneCount: number;
  resetCalibration: (g: GroupItem | string) => Promise<void>;
}

export default function GroupCalibrationPanel({
  calibRunOf,
  nowMs,
  g,
  calibMinsFor,
  setCalibStepMins,
  handleStartCalibration,
  handleNextCalibrationStep,
  busy,
  calibBusy,
  calibMetaText,
  calibWire,
  calibDoneNow,
  calibDoneCount,
  resetCalibration,
}: Props) {
  const { t, locale } = useI18n();
  return (
    <>
      <div className="w-full space-y-2 pt-1">
        <p className="text-[11px] font-mono font-bold tracking-widest uppercase text-amber-200/80">
          {t("detail.calib.title")}
        </p>
        <ol className="space-y-2">
          {CALIBRATION_STEPS.map((step, i) => {
            const stepState = calibrationStepState(calibRunOf, i, nowMs);
            const stepRemaining = calibrationStepRemainingMs(
              calibRunOf,
              i,
              nowMs,
            );
            const previousDone =
              i === 0 ||
              calibrationStepState(calibRunOf, i - 1, nowMs) === "done";
            const canStart = stepState === "idle" && previousDone;
            return (
              <li
                key={step.key}
                className="rounded-xl bg-black/20 border border-white/10 p-2.5 space-y-1.5"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`text-[11px] font-mono font-semibold ${
                      stepState === "done"
                        ? "text-emerald-200"
                        : "text-white/85"
                    }`}
                  >
                    {errorText(locale, step.label)}
                  </span>
                  <div className="flex items-center">
                    <input
                      id={`calib-mins-${g.groupId}-${step.key}`}
                      type="number"
                      min={CALIBRATION_MIN_MINS}
                      max={CALIBRATION_MAX_MINS}
                      step={1}
                      inputMode="numeric"
                      disabled={stepState !== "idle"}
                      aria-label={t("detail.calib.minutesOf", { step: errorText(locale, step.label) })}
                      value={calibMinsFor(g, i)}
                      onChange={(e) => setCalibStepMins(g, i, e.target.value)}
                      // Angka lama langsung terpilih saat fokus: mengetik
                      // angka baru menimpanya, tidak menempel jadi "3015".
                      onFocus={(e) => e.currentTarget.select()}
                      className="w-16 px-2 py-1.5 rounded-l-xl bg-black/25 border border-white/10 text-xs font-mono text-white text-center focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-300 disabled:opacity-60"
                    />
                    <span className="px-2 py-1.5 rounded-r-xl bg-white/10 border-y border-r border-white/10 text-[11px] font-mono text-white/60">
                      {t("detail.min")}
                    </span>
                  </div>
                  {stepState === "running" ? (
                    <span
                      role="timer"
                      className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-amber-500/15 border border-amber-500/40 text-[11px] font-mono font-bold text-amber-200"
                    >
                      <span
                        aria-hidden="true"
                        className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse"
                      />
                      {formatCalibrationCountdown(stepRemaining)}
                    </span>
                  ) : stepState === "done" ? (
                    <span
                      role="status"
                      className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-[11px] font-mono font-bold text-emerald-200"
                    >
                      <span aria-hidden="true">✓</span> {t("detail.calib.done")}
                    </span>
                  ) : canStart ? (
                    <button
                      type="button"
                      onClick={() =>
                        i === 0
                          ? void handleStartCalibration(g)
                          : void handleNextCalibrationStep(g, i)
                      }
                      disabled={busy || calibBusy === g.groupId}
                      className="px-3 py-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 hover:bg-amber-500/25 text-amber-100 text-[11px] font-mono font-bold transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                      title={t("detail.calib.startCount", { step: errorText(locale, step.label) })}
                    >
                      {calibBusy === g.groupId
                        ? t("detail.saving")
                        : i === 0
                          ? t("detail.calib.start")
                          : t("detail.calib.startStep")}
                    </button>
                  ) : (
                    <span className="text-[10px] font-mono text-white/35">
                      {t("detail.calib.waiting")}
                    </span>
                  )}
                </div>
                <p className="text-[10px] font-mono text-white/45">
                  {errorText(locale, step.instruction)}
                </p>
              </li>
            );
          })}
        </ol>
        {calibMetaText(calibWire[g.groupId] ?? null) && (
          <p className="text-[10px] font-mono text-white/40">
            {errorText(locale, calibMetaText(calibWire[g.groupId] ?? null) ?? "")}
          </p>
        )}
        <div className="flex w-full flex-wrap items-center gap-2">
          <span
            role={calibDoneNow ? "status" : "timer"}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-mono font-bold ${
              calibDoneNow
                ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-200"
                : "bg-amber-500/15 border-amber-500/40 text-amber-200"
            }`}
          >
            <span
              aria-hidden="true"
              className={`w-1.5 h-1.5 rounded-full ${calibDoneNow ? "bg-emerald-400" : "bg-amber-400 animate-pulse"}`}
            />
            {calibDoneNow
              ? t("detail.calib.complete")
              : calibRunOf
                ? t("detail.calib.progress", { done: calibDoneCount, total: CALIBRATION_STEPS.length })
                : t("detail.calib.notStarted")}
          </span>
          {calibRunOf !== null && (
            <button
              type="button"
              onClick={() => void resetCalibration(g)}
              disabled={busy || calibBusy === g.groupId}
              className="px-2.5 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-white/70 text-[11px] font-mono transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
              title={
                calibDoneNow
                  ? t("detail.calib.redoTitle")
                  : t("detail.calib.cancelTitle")
              }
            >
              {t(calibDoneNow ? "detail.calib.redo" : "detail.calib.cancel")}
            </button>
          )}
          <p
            id={`calib-hint-${g.groupId}`}
            className="w-full text-[11px] font-mono text-white/45"
          >
            {calibDoneNow
              ? t("detail.calib.hintDone")
              : calibRunOf
                ? t("detail.calib.hintRunning")
                : t("detail.calib.hintIdle")}
          </p>
        </div>
      </div>
    </>
  );
}
