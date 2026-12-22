"use client";

import { useI18n } from "../../../client/i18n/I18nProvider";
import { errorText } from "../../../client/i18n/error-text.ts";
import type { useBatchCalibration } from "../hooks/useBatchCalibration.ts";
import type { useSessionModal } from "../hooks/useSessionModal.ts";

import React from "react";
import {
  CameraIcon,
  PencilIcon,
  RepeatIcon,
} from "../../../components/ui/icons";
import {
  CALIBRATION_STEPS,
  calibrationDone,
  calibrationStepState,
} from "../../../shared/calibration/calibration.ts";
import {
  formatWibClockRange,
  formatWibDateTime,
} from "../../../shared/time/datetime.ts";
import type {
  BatchDetail,
  DeviceItem,
  GroupItem,
} from "../model/view-types.ts";
import {
  DEFAULT_DURATION_SECONDS,
  DataPair,
  EM_DASH,
  SD_TIMEPOINTS,
  SR_TIMEPOINTS,
  btnAksi,
  btnGhost,
  btnPrimary,
  cardCls,
  num,
  tabelNum,
} from "./detail-presentation.tsx";
import GroupCalibrationPanel from "./GroupCalibrationPanel.tsx";
interface Props {
  batch: BatchDetail;
  chamberName: (chamberId: string | null) => string;
  isAdmin: boolean;
  locked: boolean;
  coldChamberDraft: Record<string, string>;
  savingColdChamber: string | null;
  setColdChamberDraft: React.Dispatch<
    React.SetStateAction<Record<string, string>>
  >;
  setColdChamberErrors: React.Dispatch<
    React.SetStateAction<Record<string, string | null>>
  >;
  chambers: { id: string; code: string; name: string }[];
  handleSaveColdChamber: (group: GroupItem) => Promise<void>;
  coldChamberErrors: Record<string, string | null>;
  deviceLabel: (deviceId: string | null) => string | null;
  setPhotoViewer: React.Dispatch<
    React.SetStateAction<{
      title: string;
      items: Array<{ url: string; caption: string; index: number }>;
    } | null>
  >;
  busy: boolean;
  deviceForChamber: (chamberId: string | null) => DeviceItem | null;
  sessions: Pick<
    ReturnType<typeof useSessionModal>,
    | "usedCodes"
    | "tpSel"
    | "customTp"
    | "suggestNext"
    | "setResultModalSessionId"
    | "openSessionEdit"
    | "handleReopen"
    | "setConfirmDeleteSession"
    | "deletingSession"
    | "cleaning"
    | "setCleaning"
    | "handleComplete"
    | "setTpSel"
    | "setCustomTp"
    | "chSel"
    | "setChSel"
    | "handleCreateSession"
    | "tahapOf"
  >;
  calibration: Pick<
    ReturnType<typeof useBatchCalibration>,
    | "calibRun"
    | "nowMs"
    | "calibMinsFor"
    | "setCalibStepMins"
    | "handleStartCalibration"
    | "handleNextCalibrationStep"
    | "calibBusy"
    | "calibMetaText"
    | "calibWire"
    | "resetCalibration"
  >;
}

export default function BatchGroupsSection({
  batch,
  chamberName,
  isAdmin,
  locked,
  coldChamberDraft,
  savingColdChamber,
  setColdChamberDraft,
  setColdChamberErrors,
  chambers,
  handleSaveColdChamber,
  coldChamberErrors,
  deviceLabel,
  setPhotoViewer,
  busy,
  deviceForChamber,
  sessions,
  calibration,
}: Props) {
  const {
    usedCodes,
    tpSel,
    customTp,
    suggestNext,
    setResultModalSessionId,
    openSessionEdit,
    handleReopen,
    setConfirmDeleteSession,
    deletingSession,
    cleaning,
    setCleaning,
    handleComplete,
    setTpSel,
    setCustomTp,
    chSel,
    setChSel,
    handleCreateSession,
    tahapOf,
  } = sessions;
  const {
    calibRun,
    nowMs,
    calibMinsFor,
    setCalibStepMins,
    handleStartCalibration,
    handleNextCalibrationStep,
    calibBusy,
    calibMetaText,
    calibWire,
    resetCalibration,
  } = calibration;
  const { t, locale } = useI18n();

  return (
    <>
      {batch.sampleGroups.map((g) => {
        const seq =
          g.storageCondition === "cold" ? SD_TIMEPOINTS : SR_TIMEPOINTS;
        const taken = usedCodes(g);
        const available = seq.filter((code) => !taken.has(code));
        // Kalibrasi grup ini: status per langkah dan berapa langkah yang sudah habis.
        const calibRunOf = calibRun[g.groupId] ?? null;
        const calibDoneNow = calibrationDone(calibRunOf, nowMs);
        const calibDoneCount = CALIBRATION_STEPS.filter(
          (_, i) => calibrationStepState(calibRunOf, i, nowMs) === "done",
        ).length;
        const nextTahapCode =
          tpSel[g.groupId] === "CUSTOM"
            ? (customTp[g.groupId] ?? "")
            : tpSel[g.groupId] || suggestNext(g);
        return (
          <div key={g.groupId} className={cardCls}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-mono font-bold text-white tracking-widest">
                {g.groupId} •{" "}
                {t(g.storageCondition === "cold" ? "detail.group.cold" : "detail.group.room")}{" "}
                • {t("detail.count", { count: g.sampleShrimpCount })}
              </h3>
              <p className="text-[11px] font-mono text-white/45">
                {t("detail.group.schedule", { list: seq.join(" · ") })}
              </p>
            </div>
            {
              <div className="p-3 rounded-xl bg-cyan-950/20 border border-cyan-400/20 space-y-2">
                <p className="text-[11px] font-mono text-cyan-100">
                  {t("detail.group.savedChamber")}{" "}
                  {g.chamberId ? chamberName(g.chamberId) : t("detail.group.notChosen")}
                </p>
                {isAdmin && !locked && (
                  <div className="flex flex-wrap items-end gap-2">
                    <label
                      className="flex flex-col gap-1 text-[11px] font-mono text-white/80"
                      htmlFor={`cold-chamber-${g.groupId}`}
                    >
                      {t("detail.group.coldChamber")}
                      <select
                        id={`cold-chamber-${g.groupId}`}
                        value={coldChamberDraft[g.groupId] ?? g.chamberId ?? ""}
                        disabled={savingColdChamber === g.groupId}
                        onChange={(e) => {
                          setColdChamberDraft((prev) => ({
                            ...prev,
                            [g.groupId]: e.target.value,
                          }));
                          setColdChamberErrors((prev) => ({
                            ...prev,
                            [g.groupId]: null,
                          }));
                        }}
                        className="px-3 py-2 rounded-xl bg-black/25 border border-cyan-400/30 text-xs font-mono text-white min-h-[44px]"
                      >
                        <option value="" className="bg-slate-900">
                          {t("detail.group.pickChamber")}
                        </option>
                        {g.chamberId &&
                          !chambers.some((c) => c.id === g.chamberId) && (
                            <option
                              value={g.chamberId}
                              className="bg-slate-900"
                            >
                              {chamberName(g.chamberId)} ({t("detail.group.saved")})
                            </option>
                          )}
                        {chambers.map((c) => (
                          <option
                            key={c.id}
                            value={c.id}
                            className="bg-slate-900"
                          >
                            {c.name} ({c.code})
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      onClick={() => void handleSaveColdChamber(g)}
                      disabled={
                        savingColdChamber !== null ||
                        !(coldChamberDraft[g.groupId] ?? g.chamberId) ||
                        ((coldChamberDraft[g.groupId] ?? g.chamberId) ===
                          g.chamberId &&
                          g.coldStorageMode === "chamber")
                      }
                      className={btnPrimary}
                    >
                      {savingColdChamber === g.groupId
                        ? t("detail.saving")
                        : t("detail.group.saveChamber")}
                    </button>
                  </div>
                )}
                <p className="text-[10px] font-mono text-white/50">
                  {t(g.coldStorageMode === "plain_fridge" ? "detail.group.chooseHint" : "detail.group.defaultHint")}
                </p>
                {coldChamberErrors[g.groupId] && (
                  <p role="alert" className="text-xs font-mono text-rose-300">
                    {errorText(locale, coldChamberErrors[g.groupId] ?? "")}
                  </p>
                )}
              </div>
            }
            {(g.labTempC !== null ||
              g.labWeightBeforeG !== null ||
              g.labWeightAfterG !== null) && (
              <details className="text-xs text-white/60">
                <summary className="cursor-pointer min-h-11">
                  {t("detail.group.history")}
                </summary>
                <dl className="grid sm:grid-cols-3 gap-3">
                  <DataPair
                    label={t("detail.group.labTemp")}
                    value={num(g.labTempC, "", locale)}
                  />
                  <DataPair
                    label={t("detail.group.before")}
                    value={num(g.labWeightBeforeG, "", locale)}
                  />
                  <DataPair
                    label={t("detail.group.after")}
                    value={num(g.labWeightAfterG, "", locale)}
                  />
                </dl>
              </details>
            )}
            {g.sessions.length > 0 && (
              <div className="overflow-x-auto rounded-xl border border-white/10 bg-black/15">
                <table className="w-full min-w-[620px] text-left border-collapse">
                  <thead>
                    <tr className="text-[10px] uppercase tracking-widest font-mono text-white/50 border-b border-white/10">
                      <th scope="col" className="px-3 py-2">
                        {t("detail.col.stage")}
                      </th>
                      <th scope="col" className="px-3 py-2">
                        {t("detail.col.timepoint")}
                      </th>
                      <th scope="col" className="px-3 py-2">
                        {t("detail.col.temp")}
                      </th>
                      <th scope="col" className="px-3 py-2">
                        {t("detail.col.weight")}
                      </th>
                      <th scope="col" className="px-3 py-2">
                        {t("detail.col.photo")}
                      </th>
                      <th scope="col" className="px-3 py-2">
                        {t("detail.col.action")}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {g.sessions.map((s, idx) => {
                      const tahap = idx + 1;
                      const fotoTahap = batch.photos.filter(
                        (p) => p.sessionId === s.sessionId,
                      );
                      const runable = isAdmin && !locked && s.status === "open";
                      const reopnable =
                        isAdmin && !locked && !g.endedAtUtc && s.status === "incomplete";
                      const editable = isAdmin && !locked;
                      return (
                        <tr
                          key={s.sessionId}
                          className="border-b border-white/5 last:border-b-0"
                        >
                          {/* Nomor tahap + rentang jam WIB. Jam selesai dipakai
                              apa adanya dari DB (endedAtUtc); sesi yang masih
                              open ditandai "berjalan", bukan jam rencana. */}
                          <td className="px-3 py-2">
                            <span className="block text-sm font-mono font-bold text-white whitespace-nowrap">
                              {t("detail.stage.no", { n: tahap })}
                            </span>
                            {s.startedAtUtc && (
                              <span
                                className="block text-[10px] font-mono text-white/55 whitespace-nowrap"
                                title={
                                  s.endedAtUtc
                                    ? t("detail.stage.range", {
                                        start: formatWibDateTime(new Date(s.startedAtUtc)),
                                        end: formatWibDateTime(new Date(s.endedAtUtc)),
                                      })
                                    : t("detail.stage.rangeOpen", { start: formatWibDateTime(new Date(s.startedAtUtc)) })
                                }
                              >
                                (
                                {formatWibClockRange(
                                  s.startedAtUtc,
                                  s.endedAtUtc,
                                  s.status === "open" ? t("detail.stage.running") : "…",
                                )}
                                )
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2">
                            <div className="text-xs font-mono">
                              <span className="font-bold text-white">
                                {s.timepointCode}
                              </span>
                              <span className="text-white/45">
                                {" "}
                                ({t("detail.hours", { n: s.elapsedHours })})
                              </span>
                            </div>
                            {s.status === "open" ? (
                              (() => {
                                const startedMs = s.startedAtUtc
                                  ? new Date(s.startedAtUtc).getTime()
                                  : 0;
                                const targetSec =
                                  s.durationSeconds ?? DEFAULT_DURATION_SECONDS;
                                const elapsedSec =
                                  startedMs > 0
                                    ? Math.max(
                                        0,
                                        Math.floor((nowMs - startedMs) / 1000),
                                      )
                                    : 0;
                                const remSec = Math.max(
                                  0,
                                  targetSec - elapsedSec,
                                );
                                const remM = Math.floor(remSec / 60);
                                const remS = remSec % 60;
                                const timeStr = `${remM.toString().padStart(2, "0")}:${remS.toString().padStart(2, "0")}`;
                                return (
                                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 animate-pulse font-mono">
                                    <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
                                    RECORDING {timeStr}
                                  </span>
                                );
                              })()
                            ) : (
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded border uppercase font-mono ${
                                  s.status === "complete"
                                    ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/30"
                                    : "bg-white/10 text-white/60 border-white/20"
                                }`}
                                title={
                                  s.status === "incomplete"
                                    ? t("detail.stage.noData")
                                    : undefined
                                }
                              >
                                {s.status}
                              </span>
                            )}
                            {s.chamberId && (
                              <div className="text-[10px] font-mono text-white/40 mt-0.5">
                                Chamber: {chamberName(s.chamberId)}
                                {deviceLabel(s.deviceId)
                                  ? ` — ${deviceLabel(s.deviceId)}`
                                  : ""}
                              </div>
                            )}
                          </td>
                          <td
                            className="px-3 py-2 text-xs font-mono"
                            data-suhu-tahap={s.timepointCode}
                          >
                            {s.shrimpTempC === null ||
                            s.shrimpTempC === undefined
                              ? EM_DASH
                              : `${tabelNum(s.shrimpTempC, locale)} °C`}
                          </td>
                          <td
                            className="px-3 py-2 text-xs font-mono"
                            data-berat-tahap={s.timepointCode}
                          >
                            {s.shrimpWeightG === null ||
                            s.shrimpWeightG === undefined
                              ? EM_DASH
                              : `${tabelNum(s.shrimpWeightG, locale)} g`}
                          </td>
                          <td className="px-3 py-2">
                            {fotoTahap.length > 0 ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setPhotoViewer({
                                    title: t("detail.stage.photosTitle", { group: g.groupId, n: tahap, code: s.timepointCode }),
                                    items: fotoTahap.map((p, i) => ({
                                      url: p.url,
                                      caption: p.caption,
                                      index: i + 1,
                                    })),
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/30 text-cyan-200 text-[11px] font-mono"
                                aria-label={t("detail.stage.viewPhotos", { count: fotoTahap.length, n: tahap, code: s.timepointCode })}
                                title={t("detail.stage.showPhotos")}
                              >
                                <CameraIcon
                                  className="w-3.5 h-3.5"
                                  aria-hidden="true"
                                />
                                {t("detail.stage.photoCount", { count: fotoTahap.length })}
                              </button>
                            ) : (
                              <span className="text-white/30 font-mono text-xs">
                                —
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex flex-col items-start gap-1.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {s.status === "complete" && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setResultModalSessionId(s.sessionId)
                                      }
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-200 text-xs font-semibold font-mono transition-all"
                                      title={t("detail.stage.resultTitle")}
                                    >
                                      <span>📈</span> {t("detail.stage.result")}
                                    </button>
                                    <a
                                      href={`/api/v1/sessions/${encodeURIComponent(s.sessionId)}/export`}
                                      download
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 text-xs font-semibold font-mono transition-all"
                                      title={t("detail.stage.csv")}
                                    >
                                      <span>📥</span> CSV
                                    </a>
                                  </>
                                )}
                                {editable && (
                                  <button
                                    type="button"
                                    onClick={() => openSessionEdit(g, s)}
                                    className={btnAksi}
                                    aria-label={t("detail.stage.edit", { n: tahap, code: s.timepointCode })}
                                    title={t("detail.stage.editTitle")}
                                  >
                                    <PencilIcon
                                      className="w-4 h-4"
                                      aria-hidden="true"
                                    />
                                  </button>
                                )}
                                {reopnable && (
                                  <button
                                    type="button"
                                    onClick={() => void handleReopen(s)}
                                    className={btnAksi}
                                    aria-label={t("detail.stage.redo", { n: tahap, code: s.timepointCode })}
                                    title={t("detail.stage.redoTitle")}
                                  >
                                    <RepeatIcon
                                      className="w-4 h-4"
                                      aria-hidden="true"
                                    />
                                  </button>
                                )}
                                {editable && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmDeleteSession({
                                        sessionId: s.sessionId,
                                        timepointCode: s.timepointCode,
                                        tahap,
                                      })
                                    }
                                    disabled={busy || deletingSession}
                                    className={`${btnAksi} text-rose-300 hover:text-rose-200 hover:bg-rose-500/20 border-rose-500/30 flex items-center justify-center`}
                                    aria-label={t("detail.stage.delete", { n: tahap, code: s.timepointCode })}
                                    title={t("detail.stage.deleteTitle")}
                                  >
                                    <span
                                      className="text-sm leading-none"
                                      aria-hidden="true"
                                    >
                                      🗑️
                                    </span>
                                  </button>
                                )}
                              </div>
                              {runable && (
                                <label className="flex items-center gap-1.5 text-[10px] font-mono text-white/70 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={!!cleaning[s.sessionId]}
                                    onChange={(e) =>
                                      setCleaning({
                                        ...cleaning,
                                        [s.sessionId]: e.target.checked,
                                      })
                                    }
                                    className="accent-emerald-500"
                                  />
                                  {t("detail.stage.cleaning")}
                                  <button
                                    type="button"
                                    onClick={() => void handleComplete(s)}
                                    disabled={busy || !cleaning[s.sessionId]}
                                    className="px-2 py-1 rounded-lg bg-emerald-500/25 hover:bg-emerald-500/35 border border-emerald-400/40 text-emerald-100 text-[10px] font-mono font-bold disabled:opacity-50"
                                    title={
                                      !cleaning[s.sessionId]
                                        ? t("detail.stage.cleanFirst")
                                        : t("detail.stage.finish")
                                    }
                                  >
                                    {t("detail.stage.complete")}
                                  </button>
                                </label>
                              )}
                              {!editable &&
                              !runable &&
                              !reopnable &&
                              s.status !== "complete" ? (
                                <span className="text-white/30 font-mono text-xs">
                                  —
                                </span>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {g.sessions.length === 0 && (
              <p className="text-xs font-mono text-white/50">
                {t("detail.group.empty")}
              </p>
            )}
            {g.endedAtUtc && (
              <p className="text-xs font-mono text-amber-200">{t("detail.group.ended")}</p>
            )}
            {isAdmin && !locked && !g.endedAtUtc && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {(() => {
                  const nextSuggested = suggestNext(g);
                  const options = [...available];
                  if (nextSuggested && !options.includes(nextSuggested)) {
                    options.push(nextSuggested);
                  }
                  const currentSel =
                    tpSel[g.groupId] ||
                    (options.length > 0 ? options[0] : "CUSTOM");
                  const isCustom = currentSel === "CUSTOM";

                  return (
                    <>
                      <select
                        value={currentSel}
                        onChange={(e) =>
                          setTpSel({ ...tpSel, [g.groupId]: e.target.value })
                        }
                        aria-label={t("detail.new.timepoint")}
                        className="px-3 py-2 rounded-xl bg-black/25 border border-white/10 text-xs font-mono text-white"
                      >
                        {options.map((code) => (
                          <option key={code} value={code} className="bg-slate-900">
                            {code}
                          </option>
                        ))}
                        <option
                          value="CUSTOM"
                          className="bg-slate-900 text-cyan-300 font-bold"
                        >
                          {t("detail.new.custom")}
                        </option>
                      </select>
                      {isCustom && (
                        <input
                          type="text"
                          value={customTp[g.groupId] || ""}
                          onChange={(e) =>
                            setCustomTp({
                              ...customTp,
                              [g.groupId]: e.target.value.toUpperCase(),
                            })
                          }
                          placeholder={t("detail.new.example")}
                          maxLength={8}
                          aria-label={t("detail.new.customLabel")}
                          className="w-28 px-3 py-2 rounded-xl bg-black/35 border border-cyan-400/50 text-xs font-mono text-cyan-200 placeholder:text-white/30 uppercase focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-300"
                        />
                      )}
                    </>
                  );
                })()}
                {
                  <>
                    <select
                      value={chSel[g.groupId] ?? g.chamberId ?? ""}
                      onChange={(e) =>
                        setChSel({ ...chSel, [g.groupId]: e.target.value })
                      }
                      aria-label={t("detail.new.chamber")}
                      className="px-3 py-2 rounded-xl bg-black/25 border border-white/10 text-xs font-mono text-white max-w-[180px]"
                    >
                      <option value="" className="bg-slate-900">
                        Chamber: —
                      </option>
                      {chambers.map((c) => (
                        <option
                          key={c.id}
                          value={c.id}
                          className="bg-slate-900"
                        >
                          {c.name}
                        </option>
                      ))}
                    </select>
                    {/* Butir 4: device dibaca dari chamber, bukan dipilih user. */}
                    <span className="text-[11px] font-mono text-white/55">
                      {(() => {
                        const device = deviceForChamber(
                          chSel[g.groupId] ?? g.chamberId,
                        );
                        return device
                          ? `Device: ${device.mqttDeviceId}`
                          : t("detail.new.autoDevice");
                      })()}
                    </span>
                  </>
                }
                {/* Durasi pengujian hanya diisi di form tahap ke-N (modal),
                    supaya tidak ada dua kolom durasi yang bisa bertentangan. */}
                {/* Kalibrasi dua tahap: chamber tertutup, lalu chamber dibuka
                    sambil mengukur suhu & menimbang udang. Tiap langkah dihitung
                    mundur sendiri dan Start Tahap terkunci sampai keduanya habis.
                    Waktu tunggu setelahnya ikut "Durasi pengujian" di form tahap,
                    bukan langkah kalibrasi ketiga. Dulu di sini hanya ada checkbox
                    "warmup 30 menit" tanpa bukti waktu. */}
                <GroupCalibrationPanel
                  {...{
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
                  }}
                />
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => void handleCreateSession(g, "live")}
                    disabled={busy || !calibDoneNow}
                    className={btnGhost}
                    title={
                      !calibDoneNow
                        ? t("detail.new.needCalibration")
                        : t("detail.new.live")
                    }
                  >
                    {t("detail.new.start", { n: tahapOf(g, nextTahapCode) })}
                  </button>
                  <button
                    onClick={() => void handleCreateSession(g, "time_range")}
                    disabled={busy}
                    className="px-3 py-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 text-xs font-mono font-bold transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
                    title={t("detail.new.rangeTitle")}
                  >
                    ⏱️ {t("detail.new.range")}
                  </button>
                </div>
                <p className="w-full text-[11px] font-mono text-white/45">
                  {(chSel[g.groupId] ?? g.chamberId)
                    ? t("detail.new.linked")
                    : t("detail.new.pickFirst")}
                </p>
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}
