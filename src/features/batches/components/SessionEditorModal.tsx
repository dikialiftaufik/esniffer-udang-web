"use client";

import { useI18n } from "../../../client/i18n/I18nProvider";
import { errorText } from "../../../client/i18n/error-text.ts";
import type { useSessionModal } from "../hooks/useSessionModal.ts";

import {
  MAX_PHOTO_CAPTION_LENGTH,
  PHOTO_MAX_BYTES,
  PHOTO_WARN_BYTES,
  formatPhotoSize,
  isPhotoFile,
  isPhotoOversize,
  isPhotoTooLarge,
} from "../../../shared/dataset/dataset.ts";
import { WIB_TIME_ZONE } from "../../../shared/time/datetime.ts";
import { parseWibInput } from "../../../shared/time/wib-input.ts";
import type { DeviceItem, GroupItem } from "../model/view-types.ts";
import {
  DEFAULT_DURATION_MINS,
  EM_DASH,
  formatWhen,
} from "./detail-presentation.tsx";
import ObservationTempFields from "./ObservationTempFields";
import {
  CAPTION_PLACEHOLDER,
  CaptionGuide,
  PhotoSourcePicker,
} from "./PhotoUploadControls";
interface Props {
  modalGroup: GroupItem | null;
  chambers: { id: string; code: string; name: string }[];
  deviceForChamber: (chamberId: string | null) => DeviceItem | null;
  chamberName: (chamberId: string | null) => string;
  apiFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  modalTempRows: number;
  session: Pick<
    ReturnType<typeof useSessionModal>,
    | "sessionModal"
    | "setSessionModal"
    | "tahapOf"
    | "setChSel"
    | "setCheckingData"
    | "setDataCheckResult"
    | "checkingData"
    | "dataCheckResult"
    | "handleSessionModalSubmit"
  >;
}

export default function SessionEditorModal({
  modalGroup,
  chambers,
  deviceForChamber,
  chamberName,
  apiFetch,
  modalTempRows,
  session,
}: Props) {
  const {
    sessionModal,
    setSessionModal,
    tahapOf,
    setChSel,
    setCheckingData,
    setDataCheckResult,
    checkingData,
    dataCheckResult,
    handleSessionModalSubmit,
  } = session;
  const { t, locale } = useI18n();

  return (
    <>
      {sessionModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60"
          onClick={() => setSessionModal(null)}
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pre-session-title"
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "linear-gradient(180deg, #24407f 0%, #16295c 100%)",
            }}
            className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-white/15 p-5 space-y-4"
          >
            <h3
              id="pre-session-title"
              className="text-base font-mono font-bold text-white"
            >
              {t(sessionModal.mode === "edit" ? "detail.modal.editStage" : "detail.col.stage")}{" "}
              {modalGroup
                ? tahapOf(modalGroup, sessionModal.timepointCode)
                : ""}
            </h3>
            {sessionModal.mode === "create" && (
              <div className="flex p-1 rounded-xl bg-black/40 border border-white/10 gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setSessionModal((m) =>
                      m ? { ...m, captureMode: "live", err: null } : null,
                    )
                  }
                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-mono font-bold transition-all ${
                    sessionModal.captureMode !== "time_range"
                      ? "bg-rose-500/25 text-rose-200 border border-rose-400/40 shadow-sm"
                      : "text-white/60 hover:text-white/90"
                  }`}
                >
                  🔴 {t("detail.modal.live")}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSessionModal((m) =>
                      m ? { ...m, captureMode: "time_range", err: null } : null,
                    )
                  }
                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-mono font-bold transition-all ${
                    sessionModal.captureMode === "time_range"
                      ? "bg-cyan-500/25 text-cyan-200 border border-cyan-400/40 shadow-sm"
                      : "text-white/60 hover:text-white/90"
                  }`}
                >
                  ⏱️ {t("detail.modal.range")}
                </button>
              </div>
            )}
            {sessionModal.err && (
              <p
                role="alert"
                className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs font-mono"
              >
                {errorText(locale, sessionModal.err)}
              </p>
            )}
            <div className="space-y-3">
              {sessionModal.mode === "create" &&
              sessionModal.captureMode === "time_range" ? (
                <div className="space-y-3 p-3.5 rounded-xl bg-cyan-950/30 border border-cyan-500/25">
                  <div>
                    <label
                      htmlFor="pre-start-time"
                      className="block text-[12px] font-mono text-cyan-200 font-semibold mb-1"
                    >
                      {t("detail.modal.start")}
                    </label>
                    <input
                      id="pre-start-time"
                      type="datetime-local"
                      value={sessionModal.startTimeWib ?? ""}
                      onChange={(e) =>
                        setSessionModal((m) =>
                          m ? { ...m, startTimeWib: e.target.value } : null,
                        )
                      }
                      className="w-full px-3 py-2 rounded-xl bg-black/30 border border-cyan-400/30 text-white text-sm font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
                    />
                    <p className="text-[11px] font-mono text-cyan-200/60 mt-1">
                      {t("detail.modal.startHint")}
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="pre-dur-range"
                      className="block text-[12px] font-mono text-cyan-200 font-semibold mb-1"
                    >
                      {t("detail.modal.period")}
                    </label>
                    <input
                      id="pre-dur-range"
                      type="number"
                      min="1"
                      max="120"
                      value={sessionModal.durationMinutes}
                      onChange={(e) =>
                        setSessionModal((m) =>
                          m
                            ? {
                                ...m,
                                durationMinutes: Math.max(
                                  1,
                                  Math.min(120, Number(e.target.value) || 15),
                                ),
                              }
                            : null,
                        )
                      }
                      className="w-full px-3 py-2 rounded-xl bg-black/30 border border-cyan-400/30 text-white text-sm font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
                    />
                    <p className="text-[11px] font-mono text-cyan-200/60 mt-1">
                      {t("detail.modal.periodHint")}
                    </p>
                  </div>

                  {/* Pemilihan Chamber di dalam modal */}
                  {(() => {
                    return (
                      <div>
                        <label
                          htmlFor="modal-chamber-select"
                          className="block text-[12px] font-mono text-cyan-200 font-semibold mb-1"
                        >
                          {t("detail.modal.chamber")}{" "}
                          <span className="text-rose-400">*</span>
                        </label>
                        <select
                          id="modal-chamber-select"
                          value={sessionModal.chamberId || ""}
                          onChange={(e) => {
                            const val = e.target.value;
                            setSessionModal((m) =>
                              m ? { ...m, chamberId: val } : null,
                            );
                            setChSel((prev) => ({
                              ...prev,
                              [sessionModal.groupId]: val,
                            }));
                          }}
                          className="w-full px-3 py-2 rounded-xl bg-black/30 border border-cyan-400/40 text-white text-xs font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
                        >
                          <option value="" className="bg-slate-900">
                            {t("detail.modal.pick")}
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
                        <p className="text-[11px] font-mono text-cyan-200/70 mt-1">
                          {(() => {
                            const dev = deviceForChamber(
                              sessionModal.chamberId || null,
                            );
                            return dev
                              ? t("detail.modal.device", { id: dev.mqttDeviceId, name: dev.name })
                              : t("detail.modal.needChamber");
                          })()}
                        </p>
                      </div>
                    );
                  })()}

                  {/* Info Box Ringkasan Rentang Waktu */}
                  {(() => {
                    const parsed = parseWibInput(
                      sessionModal.startTimeWib ?? "",
                    );
                    if (!parsed.date) return null;
                    const end = new Date(
                      parsed.date.getTime() +
                        sessionModal.durationMinutes * 60_000,
                    );
                    const startWibStr = formatWhen(locale, parsed.date);
                    const endHourStr = new Intl.DateTimeFormat("id-ID", {
                      hour: "2-digit",
                      minute: "2-digit",
                      timeZone: WIB_TIME_ZONE,
                    }).format(end);

                    const chamberCode = sessionModal.chamberId
                      ? chamberName(sessionModal.chamberId)
                      : t("detail.modal.noChamber");

                    const startUtcIso = parsed.date
                      .toISOString()
                      .replace("T", " ")
                      .slice(0, 19);
                    const endUtcIso = end
                      .toISOString()
                      .replace("T", " ")
                      .slice(0, 19);

                    const handleCheckData = async () => {
                      if (!sessionModal.chamberId) return;
                      setCheckingData(true);
                      setDataCheckResult(null);
                      try {
                        const fromIso = parsed.date!.toISOString();
                        const toIso = end.toISOString();
                        const res = await apiFetch(
                          `/api/v1/chambers/${encodeURIComponent(sessionModal.chamberId)}/history?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}&limit=1`,
                        );
                        if (!res.ok) {
                          setDataCheckResult({
                            ok: false,
                            msg: t("detail.modal.checkFailed", { status: res.status }),
                          });
                          return;
                        }
                        const json = await res.json();
                        if (Array.isArray(json?.data) && json.data.length > 0) {
                          setDataCheckResult({
                            ok: true,
                            msg: t("detail.modal.found"),
                          });
                        } else {
                          setDataCheckResult({
                            ok: false,
                            msg: t("detail.modal.notFound"),
                          });
                        }
                      } catch (checkErr) {
                        setDataCheckResult({
                          ok: false,
                          msg:
                            checkErr instanceof Error
                              ? checkErr.message
                              : t("detail.modal.noServer"),
                        });
                      } finally {
                        setCheckingData(false);
                      }
                    };

                    return (
                      <div className="p-3 rounded-lg bg-black/40 border border-white/10 text-[11px] font-mono space-y-2">
                        <div>
                          <p className="text-white/80">
                            <span className="text-cyan-300 font-semibold">
                              {t("detail.modal.rangeLabel")}
                            </span>{" "}
                            {startWibStr} – {endHourStr} WIB (
                            {t("detail.modal.minutes", { n: sessionModal.durationMinutes })})
                          </p>
                          <p className="text-[10px] text-white/40">
                            ({t("detail.modal.utc", { from: startUtcIso, to: endUtcIso })})
                          </p>
                        </div>
                        <p className="text-white/60">
                          <span className="text-white/80 font-semibold">
                            {t("detail.modal.target")}
                          </span>{" "}
                          <span
                            className={
                              sessionModal.chamberId
                                ? "text-emerald-300 font-semibold"
                                : "text-rose-300 font-bold"
                            }
                          >
                            {chamberCode}
                          </span>
                        </p>
                        {sessionModal.chamberId && (
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={() => void handleCheckData()}
                              disabled={checkingData}
                              className="px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/30 text-cyan-200 text-[11px] font-mono transition-colors disabled:opacity-50"
                            >
                              {checkingData
                                ? t("detail.modal.checking")
                                : t("detail.modal.check")}
                            </button>
                            {dataCheckResult && (
                              <p
                                className={`mt-2 p-2 rounded-lg border text-[11px] leading-relaxed ${
                                  dataCheckResult.ok
                                    ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-200"
                                    : "bg-amber-500/15 border-amber-500/30 text-amber-200"
                                }`}
                              >
                                {dataCheckResult.msg}
                              </p>
                            )}
                          </div>
                        )}
                        <p className="text-white/40 text-[10px]">
                          {t("detail.modal.autoLink")}
                        </p>
                      </div>
                    );
                  })()}
                </div>
              ) : sessionModal.mode === "create" ? (
                <div>
                  <label
                    htmlFor="pre-dur"
                    className="block text-[12px] font-mono text-white/75 mb-1"
                  >
                    {t("detail.modal.duration")}
                  </label>
                  <input
                    id="pre-dur"
                    type="number"
                    min="1"
                    max="120"
                    aria-label={t("detail.modal.durationLabel")}
                    value={sessionModal.durationMinutes}
                    onChange={(e) =>
                      setSessionModal((m) =>
                        m
                          ? {
                              ...m,
                              durationMinutes: Math.max(
                                1,
                                Math.min(120, Number(e.target.value) || 15),
                              ),
                            }
                          : null,
                      )
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-black/25 border border-white/10 text-white text-sm font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                  />
                  <p className="text-[11px] font-mono text-white/45 mt-1">
                    {t("detail.modal.durationHint", { n: DEFAULT_DURATION_MINS })}
                  </p>
                </div>
              ) : null}
              {/* Jumlah udang per sesi berasal dari pengelompokan batch (wizard
                  langkah 3). Disabled karena mengubahnya berarti mengubah
                  batch, bukan sesi ini — dan angkanya menentukan panjang baris
                  suhu per ekor di bawah. */}
              <div>
                <label
                  htmlFor="pre-sample-count"
                  className="block text-[12px] font-mono text-white/75 mb-1"
                >
                  {t(modalGroup?.storageCondition === "cold" ? "detail.modal.countCold" : "detail.modal.countRoom")}
                </label>
                <input
                  id="pre-sample-count"
                  type="text"
                  disabled
                  value={
                    modalGroup
                      ? t("detail.count", { count: modalGroup.sampleShrimpCount })
                      : EM_DASH
                  }
                  aria-describedby="pre-sample-count-hint"
                  className="w-full px-3 py-2.5 rounded-xl bg-black/25 border border-white/10 text-white/70 text-sm font-mono cursor-not-allowed opacity-70"
                />
                <p
                  id="pre-sample-count-hint"
                  className="text-[11px] font-mono text-white/45 mt-1"
                >
                  {t("detail.modal.countHint")}
                </p>
              </div>
              {sessionModal.mode === "create" && (
                <p className="text-[11px] font-mono text-cyan-100/70">
                  {t("detail.modal.measureHint")}
                </p>
              )}
              {sessionModal.mode === "create" ? (
                <ObservationTempFields
                  count={modalTempRows}
                  values={sessionModal.shrimpTemps}
                  onChangeRow={(index, value) =>
                    setSessionModal((m) =>
                      m
                        ? {
                            ...m,
                            shrimpTemps: m.shrimpTemps.map((old, i) =>
                              i === index ? value : old,
                            ),
                          }
                        : null,
                    )
                  }
                />
              ) : (
                <div>
                  <label
                    htmlFor="pre-temp"
                    className="block text-[12px] font-mono text-white/75 mb-1"
                  >
                    {t("detail.obs.temp")}
                  </label>
                  <input
                    id="pre-temp"
                    type="number"
                    step="any"
                    lang="en"
                    inputMode="decimal"
                    aria-label={t("detail.modal.tempLabel")}
                    value={sessionModal.shrimpTemps[0] ?? ""}
                    onChange={(e) =>
                      setSessionModal((m) =>
                        m ? { ...m, shrimpTemps: [e.target.value] } : null,
                      )
                    }
                    placeholder={t("detail.modal.tempExample")}
                    className="w-full px-3 py-2.5 rounded-xl bg-black/25 border border-white/10 text-white text-sm font-mono placeholder:text-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                  />
                  <p className="text-[11px] font-mono text-white/45 mt-1">
                    {t("detail.modal.tempHint")}
                  </p>
                </div>
              )}
              <div>
                <label
                  htmlFor="pre-weight"
                  className="block text-[12px] font-mono text-white/75 mb-1"
                >
                  {t("detail.modal.weight")}
                </label>
                <input
                  id="pre-weight"
                  type="number"
                  step="0.1"
                  aria-label={t("detail.modal.weightLabel")}
                  value={sessionModal.shrimpWeightG}
                  onChange={(e) =>
                    setSessionModal((m) =>
                      m ? { ...m, shrimpWeightG: e.target.value } : null,
                    )
                  }
                  placeholder={t("detail.modal.weightExample")}
                  className="w-full px-3 py-2.5 rounded-xl bg-black/25 border border-white/10 text-white text-sm font-mono placeholder:text-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                />
                <p className="text-[11px] font-mono text-white/45 mt-1">
                  {t("detail.modal.weightHint")}
                </p>
              </div>
              <div className="space-y-1.5">
                <p className="block text-[12px] font-mono text-white/75">
                  {t("detail.modal.photos")}
                </p>
                <CaptionGuide />
                <PhotoSourcePicker
                  id="session-photo"
                  onFiles={(list) => {
                    const incoming = Array.from(list ?? []);
                    // Ukuran tidak menyaring: foto besar tetap dilampirkan, hanya
                    // diberi peringatan di daftar. Yang dilewati cuma berkas yang
                    // bukan JPG/JPEG/PNG atau di atas pagar pengaman server.
                    const usable = incoming.filter(
                      (f) => isPhotoFile(f) && !isPhotoTooLarge(f.size),
                    );
                    if (usable.length === 0) {
                      if (incoming.length > 0) {
                        setSessionModal((m) =>
                          m
                            ? {
                                ...m,
                                err: t("detail.modal.skipped", { size: formatPhotoSize(PHOTO_MAX_BYTES) }),
                              }
                            : null,
                        );
                      }
                      return;
                    }
                    // URL pratinjau dibuat di luar updater state supaya tidak ganda
                    // saat React memanggil updater-nya dua kali.
                    const previews = usable.map((f) => URL.createObjectURL(f));
                    // DITAMBAH, bukan diganti: kamera ponsel mengembalikan satu foto
                    // per pengambilan dan foto sebelumnya tidak boleh hilang walau
                    // captionnya belum terisi.
                    setSessionModal((m) =>
                      m
                        ? {
                            ...m,
                            photos: [...m.photos, ...usable],
                            photoPreviews: [...m.photoPreviews, ...previews],
                            photoCaptions: [
                              ...m.photoCaptions,
                              ...usable.map(() => ""),
                            ],
                            err:
                              usable.length === incoming.length
                                ? null
                                : t("detail.modal.someSkipped", { size: formatPhotoSize(PHOTO_MAX_BYTES) }),
                          }
                        : null,
                    );
                  }}
                />
                {sessionModal.photos.length > 0 && (
                  <p
                    className="text-[11px] font-mono text-white/55"
                    role="status"
                  >
                    {t("detail.modal.attached", { count: sessionModal.photos.length })}
                    {sessionModal.photoCaptions.some((c) => c.trim() === "") ? ` · ${t("detail.modal.needCaption")}` : ""}
                    . {t("detail.photos.appended")}
                  </p>
                )}
                {sessionModal.photoPreviews.length > 0 && (
                  <div className="grid grid-cols-2 gap-2 mt-2">
                    {sessionModal.photoPreviews.map((src, i) => {
                      const size = sessionModal.photos[i]?.size ?? 0;
                      const oversize = isPhotoOversize(size);
                      return (
                        <div key={src} className="relative space-y-1">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={src}
                            alt={t("detail.photos.preview", { n: i + 1 })}
                            className="w-full h-20 object-cover rounded-lg border border-white/10"
                          />
                          <p
                            className={`text-[10px] font-mono ${oversize ? "text-amber-300" : "text-white/40"}`}
                            role={oversize ? "status" : undefined}
                          >
                            {formatPhotoSize(size)}
                            {oversize
                              ? ` · ${t("detail.photos.large", { size: formatPhotoSize(PHOTO_WARN_BYTES) })}`
                              : ""}
                          </p>
                          <input
                            type="text"
                            maxLength={MAX_PHOTO_CAPTION_LENGTH}
                            autoComplete="off"
                            aria-label={t("detail.photos.captionOf", { n: i + 1 })}
                            value={sessionModal.photoCaptions[i] ?? ""}
                            onChange={(e) =>
                              setSessionModal((m) =>
                                m
                                  ? {
                                      ...m,
                                      photoCaptions: m.photoCaptions.map(
                                        (c, j) =>
                                          j === i ? e.target.value : c,
                                      ),
                                    }
                                  : null,
                              )
                            }
                            placeholder={CAPTION_PLACEHOLDER}
                            className="w-full text-[11px] font-mono px-2 py-1 rounded-lg bg-black/25 border border-white/10 text-white/80 placeholder:text-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              URL.revokeObjectURL(src);
                              setSessionModal((m) =>
                                m
                                  ? {
                                      ...m,
                                      photos: m.photos.filter(
                                        (_, j) => j !== i,
                                      ),
                                      photoPreviews: m.photoPreviews.filter(
                                        (_, j) => j !== i,
                                      ),
                                      photoCaptions: m.photoCaptions.filter(
                                        (_, j) => j !== i,
                                      ),
                                    }
                                  : null,
                              );
                            }}
                            aria-label={t("detail.photos.unpick", { n: i + 1 })}
                            className="absolute -top-2 -right-2 w-8 h-8 rounded-full bg-rose-500/90 text-white text-[12px] font-bold leading-none flex items-center justify-center hover:bg-rose-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-200"
                          >
                            ×
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setSessionModal(null)}
                disabled={sessionModal.busy}
                className="flex-1 py-2.5 rounded-xl bg-transparent hover:bg-white/10 border border-white/15 text-white/80 text-sm font-mono font-bold transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
              >
                {t("detail.cancel")}
              </button>
              <button
                onClick={() => void handleSessionModalSubmit()}
                disabled={sessionModal.busy}
                className={`flex-1 py-2.5 rounded-xl text-sm font-mono font-bold transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 ${
                  sessionModal.mode === "edit"
                    ? "bg-blue-500/25 hover:bg-blue-500/35 border border-blue-400/50 text-blue-100 focus-visible:ring-blue-400/60"
                    : sessionModal.captureMode === "time_range"
                      ? "bg-cyan-500/25 hover:bg-cyan-500/35 border border-cyan-400/50 text-cyan-100 focus-visible:ring-cyan-400/60"
                      : "bg-emerald-500/25 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-100 focus-visible:ring-emerald-400/60"
                }`}
              >
                {sessionModal.busy
                  ? t("detail.processing")
                  : sessionModal.mode === "edit"
                    ? t("detail.modal.save")
                    : sessionModal.captureMode === "time_range"
                      ? t("detail.modal.fetch")
                      : t("detail.modal.startLive")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
