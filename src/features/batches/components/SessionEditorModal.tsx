"use client";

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
  dtFmt,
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
              {sessionModal.mode === "edit" ? "Edit Tahap" : "Tahap"}{" "}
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
                  🔴 Rekam Langsung (Live)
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
                  ⏱️ Rentang Waktu (Jam Tertentu)
                </button>
              </div>
            )}
            {sessionModal.err && (
              <p
                role="alert"
                className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs font-mono"
              >
                {sessionModal.err}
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
                      Waktu Mulai Pengujian (WIB)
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
                      Format WIB (UTC+7). Masukkan tanggal dan jam mulai
                      pengambilan data sensor.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="pre-dur-range"
                      className="block text-[12px] font-mono text-cyan-200 font-semibold mb-1"
                    >
                      Periode / Durasi Pengujian (menit)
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
                      Default 15 menit (1 s/d 120 menit).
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
                          Pilih Chamber Pengujian{" "}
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
                            -- Pilih Chamber --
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
                              ? `Device terhubung: ${dev.mqttDeviceId} (${dev.name})`
                              : "Pilih chamber agar data telemetri sensor dapat ditarik";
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
                    const startWibStr = dtFmt.format(parsed.date);
                    const endHourStr = new Intl.DateTimeFormat("id-ID", {
                      hour: "2-digit",
                      minute: "2-digit",
                      timeZone: WIB_TIME_ZONE,
                    }).format(end);

                    const chamberCode = sessionModal.chamberId
                      ? chamberName(sessionModal.chamberId)
                      : "⚠️ Chamber Belum Dipilih";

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
                            msg: `Gagal memeriksa database (${res.status}).`,
                          });
                          return;
                        }
                        const json = await res.json();
                        if (Array.isArray(json?.data) && json.data.length > 0) {
                          setDataCheckResult({
                            ok: true,
                            msg: "✅ Data sensor ditemukan di database pada rentang waktu ini dan siap ditarik!",
                          });
                        } else {
                          setDataCheckResult({
                            ok: false,
                            msg: "⚠️ Belum ada pembacaan sensor pada rentang waktu ini di chamber tersebut. Periksa apakah jam WIB atau tanggal sudah sesuai dengan waktu pengiriman data ESP32.",
                          });
                        }
                      } catch (checkErr) {
                        setDataCheckResult({
                          ok: false,
                          msg:
                            checkErr instanceof Error
                              ? checkErr.message
                              : "Gagal menghubungi server.",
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
                              Rentang Waktu:
                            </span>{" "}
                            {startWibStr} – {endHourStr} WIB (
                            {sessionModal.durationMinutes} menit)
                          </p>
                          <p className="text-[10px] text-white/40">
                            (Waktu UTC server: {startUtcIso} s/d {endUtcIso}{" "}
                            UTC)
                          </p>
                        </div>
                        <p className="text-white/60">
                          <span className="text-white/80 font-semibold">
                            Target Chamber:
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
                                ? "⏳ Memeriksa ke database…"
                                : "🔍 Periksa Ketersediaan Data di Chamber Ini"}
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
                          Data sensor pada rentang waktu ini akan otomatis
                          diambil dan dikaitkan ke tahap pengujian ini.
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
                    Durasi pengujian (menit)
                  </label>
                  <input
                    id="pre-dur"
                    type="number"
                    min="1"
                    max="120"
                    aria-label="Durasi pengujian sensor dalam menit (1 - 120 menit)"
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
                    Default {DEFAULT_DURATION_MINS} menit (1–120). Angka ini
                    menjadi durasi sesi yang tersimpan dan rentang jam di kolom
                    Tahap. Grafik hasil pengujian sensor akan otomatis
                    ditampilkan saat pengujian selesai.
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
                  Jumlah udang per sesi{" "}
                  {modalGroup?.storageCondition === "cold"
                    ? "suhu dingin (SD)"
                    : "suhu ruang (SR)"}{" "}
                  (ekor)
                </label>
                <input
                  id="pre-sample-count"
                  type="text"
                  disabled
                  value={
                    modalGroup
                      ? `${modalGroup.sampleShrimpCount} ekor`
                      : EM_DASH
                  }
                  aria-describedby="pre-sample-count-hint"
                  className="w-full px-3 py-2.5 rounded-xl bg-black/25 border border-white/10 text-white/70 text-sm font-mono cursor-not-allowed opacity-70"
                />
                <p
                  id="pre-sample-count-hint"
                  className="text-[11px] font-mono text-white/45 mt-1"
                >
                  Dari pengelompokan batch. Untuk mengubahnya, koreksi
                  pengelompokan lewat ikon pensil.
                </p>
              </div>
              {sessionModal.mode === "create" && (
                <p className="text-[11px] font-mono text-cyan-100/70">
                  Isi hasil pengukuran saat chamber dibuka (tahap 2 kalibrasi):
                  suhu tiap udang dan berat totalnya.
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
                            shrimpTemps: m.shrimpTemps.map((t, i) =>
                              i === index ? value : t,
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
                    Suhu udang (°C)
                  </label>
                  <input
                    id="pre-temp"
                    type="number"
                    step="any"
                    lang="en"
                    inputMode="decimal"
                    aria-label="Suhu udang dalam derajat Celsius, titik desimal pakai titik"
                    value={sessionModal.shrimpTemps[0] ?? ""}
                    onChange={(e) =>
                      setSessionModal((m) =>
                        m ? { ...m, shrimpTemps: [e.target.value] } : null,
                      )
                    }
                    placeholder="Contoh: 28.5"
                    className="w-full px-3 py-2.5 rounded-xl bg-black/25 border border-white/10 text-white text-sm font-mono placeholder:text-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                  />
                  <p className="text-[11px] font-mono text-white/45 mt-1">
                    Angka desimal menggunakan titik, mis. 28.5 (tanpa batas
                    rentang). Kosongkan untuk menghapus nilai tahap ini.
                  </p>
                </div>
              )}
              <div>
                <label
                  htmlFor="pre-weight"
                  className="block text-[12px] font-mono text-white/75 mb-1"
                >
                  Berat total udang (g)
                </label>
                <input
                  id="pre-weight"
                  type="number"
                  step="0.1"
                  aria-label="Berat total udang dalam gram, titik desimal pakai titik"
                  value={sessionModal.shrimpWeightG}
                  onChange={(e) =>
                    setSessionModal((m) =>
                      m ? { ...m, shrimpWeightG: e.target.value } : null,
                    )
                  }
                  placeholder="Contoh: 478.5"
                  className="w-full px-3 py-2.5 rounded-xl bg-black/25 border border-white/10 text-white text-sm font-mono placeholder:text-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                />
                <p className="text-[11px] font-mono text-white/45 mt-1">
                  Angka desimal menggunakan titik, mis. 478.5
                </p>
              </div>
              <div className="space-y-1.5">
                <p className="block text-[12px] font-mono text-white/75">
                  Foto dokumentasi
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
                                err: `File dilewati: wajib JPG/JPEG/PNG, maksimal ${formatPhotoSize(PHOTO_MAX_BYTES)}.`,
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
                                : `Beberapa file dilewati: wajib JPG/JPEG/PNG, maksimal ${formatPhotoSize(PHOTO_MAX_BYTES)}.`,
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
                    {sessionModal.photos.length} foto siap dilampirkan ke tahap
                    ini
                    {sessionModal.photoCaptions.some((c) => c.trim() === "")
                      ? " · isi caption sebelum menyimpan tahap"
                      : ""}
                    . Foto baru ditambahkan, tidak menggantikan yang lama.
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
                            alt={`Pratinjau foto ${i + 1}`}
                            className="w-full h-20 object-cover rounded-lg border border-white/10"
                          />
                          <p
                            className={`text-[10px] font-mono ${oversize ? "text-amber-300" : "text-white/40"}`}
                            role={oversize ? "status" : undefined}
                          >
                            {formatPhotoSize(size)}
                            {oversize
                              ? ` · > ${formatPhotoSize(PHOTO_WARN_BYTES)}, tetap bisa diunggah`
                              : ""}
                          </p>
                          <input
                            type="text"
                            maxLength={MAX_PHOTO_CAPTION_LENGTH}
                            autoComplete="off"
                            aria-label={`Caption foto ${i + 1}`}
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
                            aria-label={`Hapus foto ${i + 1} dari pilihan`}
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
                Batal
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
                  ? "Memproses…"
                  : sessionModal.mode === "edit"
                    ? "Simpan Perubahan"
                    : sessionModal.captureMode === "time_range"
                      ? "Ambil Data Sesi"
                      : "Mulai Sesi (Live)"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
