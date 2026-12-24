"use client";

import Link from "next/link";
import type React from "react";
import { chamberDisplayName } from "../../../../client/i18n/chamber-name.ts";
import { errorText } from "../../../../client/i18n/error-text.ts";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { Icon } from "../../../../components/shell/dashboard/icons";
import { BUTTON, BUTTON_ACTION, CONTROL_ICON } from "../../../../components/ui/controls";
import {
  CALIBRATION_STEPS,
  calibrationStepRemainingMs,
  formatCalibrationCountdown,
} from "../../../../shared/calibration/calibration.ts";
import type { useBatchCalibration } from "../../hooks/useBatchCalibration.ts";
import type { useStageLifecycle } from "../../hooks/useStageLifecycle.ts";
import type { DeviceItem, GroupItem } from "../../model/view-types.ts";
import { prepState } from "../../model/wizard-view.ts";
import CalibrationStep from "../wizard/CalibrationStep";
import ChamberStep, { STEP_NUMBER } from "../wizard/ChamberStep";
import { ERROR, HINT, LABEL, NOTE, PANEL, SUBTITLE, TITLE } from "../wizard/styles.ts";
import RunningStageCard from "./RunningStageCard";

export interface PrepColumnProps {
  batchId: string;
  group: GroupItem;
  isAdmin: boolean;
  busy: boolean;
  chambers: { id: string; code: string; name: string }[];
  chamberName: (chamberId: string | null) => string;
  deviceForChamber: (chamberId: string | null) => DeviceItem | null;
  coldChamberDraft: Record<string, string>;
  setColdChamberDraft: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  setColdChamberErrors: React.Dispatch<React.SetStateAction<Record<string, string | null>>>;
  savingColdChamber: string | null;
  coldChamberErrors: Record<string, string | null>;
  handleSaveColdChamber: (group: GroupItem, chamberId?: string) => Promise<boolean>;
  sessions: Pick<
    ReturnType<typeof useStageLifecycle>,
    "cleaning" | "setCleaning" | "handleComplete"
  >;
  calibration: Pick<
    ReturnType<typeof useBatchCalibration>,
    | "calibRun"
    | "calibWire"
    | "nowMs"
    | "calibBusy"
    | "calibMinsFor"
    | "setCalibStepMins"
    | "handleNextCalibrationStep"
    | "resetCalibration"
    | "calibMetaText"
  >;
}

/** Kolom kiri: ruang deteksi → kalibrasi → ambil data (atau tahap yang sedang merekam). */
export default function PrepColumn(props: PrepColumnProps) {
  const { group, isAdmin, busy, chambers, chamberName, calibration, sessions } = props;
  const { t, locale } = useI18n();
  const id = group.groupId;
  const ended = Boolean(group.endedAtUtc);
  const running = group.sessions.filter((s) => s.status === "open");
  const run = calibration.calibRun[id] ?? null;
  const prep = prepState({ chamberSaved: Boolean(group.chamberId), run, nowMs: calibration.nowMs });
  const calibBusy = calibration.calibBusy === id;

  const chosen = props.coldChamberDraft[id] ?? group.chamberId ?? "";
  const saving = props.savingColdChamber === id;
  const device = props.deviceForChamber(chosen || null)?.mqttDeviceId ?? null;
  const roomName = group.chamberId ? chamberDisplayName(chamberName(group.chamberId), t) : "—";
  // Ruang tersimpan yang sudah nonaktif tetap tampil sebagai pilihan.
  const rooms =
    group.chamberId && !chambers.some((c) => c.id === group.chamberId)
      ? [...chambers, { id: group.chamberId, name: chamberName(group.chamberId), code: t("detail.group.saved") }]
      : chambers;

  /** Kalibrasi ruang sebelumnya tidak berlaku untuk ruang baru. */
  const save = async (chamberId: string) => {
    const moved = chamberId !== group.chamberId;
    if ((await props.handleSaveColdChamber(group, chamberId)) && moved && run) {
      await calibration.resetCalibration(group);
    }
  };
  const choose = (chamberId: string) => {
    props.setColdChamberDraft((all) => ({ ...all, [id]: chamberId }));
    props.setColdChamberErrors((all) => ({ ...all, [id]: null }));
    // Sesudah dikonfirmasi "Ganti & ulangi", pilihan langsung disimpan.
    if (run && chamberId && chamberId !== group.chamberId) void save(chamberId);
  };

  const cards = [prep.calib1, prep.calib2].map((state, i) => ({
    state,
    minutes: calibration.calibMinsFor(group, i),
    remaining: formatCalibrationCountdown(calibrationStepRemainingMs(run, i, calibration.nowMs)),
    instruction: errorText(locale, CALIBRATION_STEPS[i].instruction),
    onMinutes: (value: string) => calibration.setCalibStepMins(group, i, value),
    onStart: () => void calibration.handleNextCalibrationStep(group, i),
    onRestart: () => void calibration.resetCalibration(group),
  }));
  const meta = calibration.calibMetaText(calibration.calibWire[id] ?? null);
  // Saat hitungan berjalan, tombol ulang sudah ada di kartunya.
  const idle = prep.calib1 !== "running" && prep.calib2 !== "running";

  const captureHref = (mode: "live" | "time_range") =>
    `/batches/${encodeURIComponent(props.batchId)}/capture?kelompok=${group.storageCondition === "cold" ? "sd" : "sr"}&mode=${mode}`;

  const stageNo = group.sessions.length + 1;
  const rangeCapture = (
    <Link href={captureHref("time_range")} className={`${BUTTON} w-full`}>
      <Icon name="clock" size={CONTROL_ICON} />
      {t("detail.test.range")}
    </Link>
  );

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <h2 className={TITLE}>{t("wizard.test.prep")}</h2>

      {isAdmin ? (
        <ChamberStep
          side
          chambers={rooms}
          value={chosen}
          device={device}
          needsConfirm={Boolean(run)}
          onChoose={choose}
          hint={t(group.coldStorageMode === "plain_fridge" ? "detail.group.chooseHint" : "wizard.chamber.hint")}
          action={
            <button
              type="button"
              onClick={() => void save(chosen)}
              disabled={
                props.savingColdChamber !== null ||
                !chosen ||
                (chosen === group.chamberId && group.coldStorageMode === "chamber")
              }
              className={`${BUTTON} shrink-0`}
            >
              <Icon name="check" size={CONTROL_ICON} />
              {t(saving ? "detail.saving" : "detail.test.save")}
            </button>
          }
        />
      ) : (
        <dl className={`${PANEL} m-0`}>
          <dt className={HINT}>{t("wizard.chamber.title")}</dt>
          <dd className={`${LABEL} m-0`}>{roomName}</dd>
        </dl>
      )}
      {props.coldChamberErrors[id] && (
        <p role="alert" className={ERROR}>{errorText(locale, props.coldChamberErrors[id] ?? "")}</p>
      )}

      {ended && <p role="status" className={NOTE}>{t("detail.group.ended")}</p>}

      {isAdmin && !ended && (
        <CalibrationStep
          side
          cards={cards}
          busy={busy || calibBusy}
          footer={
            run && (
              <div className="flex flex-col items-start gap-2">
                {meta && <p className={`${HINT} break-words`}>{errorText(locale, meta)}</p>}
                {idle && (
                  <button
                    type="button"
                    disabled={busy || calibBusy}
                    onClick={() => void calibration.resetCalibration(group)}
                    className={`${BUTTON} w-full`}
                  >
                    <Icon name="refresh" size={CONTROL_ICON} />
                    {t(prep.sessionEnabled ? "wizard.calibration.restart" : "detail.calib.cancelTitle")}
                  </button>
                )}
              </div>
            )
          }
        />
      )}

      {running.map((session) => (
        <RunningStageCard
          key={session.sessionId}
          session={session}
          stageNo={group.sessions.indexOf(session) + 1}
          nowMs={calibration.nowMs}
          isAdmin={isAdmin}
          busy={busy}
          cleaned={Boolean(sessions.cleaning[session.sessionId])}
          onCleaned={(value) => sessions.setCleaning((all) => ({ ...all, [session.sessionId]: value }))}
          onComplete={() => void sessions.handleComplete(session)}
        />
      ))}

      {/* Data rentang waktu lampau tetap bisa diambil saat ada tahap yang merekam. */}
      {isAdmin && !ended && running.length > 0 && (
        <div className={PANEL}>
          {rangeCapture}
        </div>
      )}

      {isAdmin && !ended && running.length === 0 && (
        <section className={PANEL} aria-labelledby={`capture-${id}`}>
          <div className="flex items-center gap-2">
            <span aria-hidden="true" className={STEP_NUMBER}>3</span>
            <h3 id={`capture-${id}`} className={SUBTITLE}>
              {t("detail.test.captureTitle")}
            </h3>
          </div>
          {prep.sessionEnabled && <p className={HINT}>{t("detail.test.captureDesc")}</p>}
          {prep.sessionEnabled ? (
            <Link href={captureHref("live")} className={`${BUTTON_ACTION} w-full`}>
              <Icon name="play" size={CONTROL_ICON} />
              {t("detail.test.capture", { n: stageNo })}
            </Link>
          ) : (
            <button type="button" disabled className={`${BUTTON_ACTION} w-full`}>
              <Icon name="play" size={CONTROL_ICON} />
              {t("detail.test.capture", { n: stageNo })}
            </button>
          )}
          {prep.sessionEnabled && <p className={HINT}>{t("detail.test.liveHint")}</p>}
          {rangeCapture}
        </section>
      )}
    </div>
  );
}
