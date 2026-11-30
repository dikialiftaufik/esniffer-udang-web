"use client";

import { PencilIcon } from "../../../components/ui/icons";
import {
  coolerTempWarning,
  shrimpCountWarning,
} from "../model/batch-wizard.ts";
import type { BatchDetail } from "../model/view-types.ts";
import BatchEditForm from "./BatchEditForm";
import {
  CONDITION_LABEL,
  DataPair,
  SOURCE_LABEL,
  VISUAL_LABEL,
  btnGhost,
  cardCls,
  dtFmt,
  durationText,
  num,
  numWithWarning,
} from "./detail-presentation.tsx";
interface Props {
  isAdmin: boolean;
  locked: boolean;
  editOpen: boolean;
  startEdit: () => void;
  batch: BatchDetail;
  savingEdit: boolean;
  editError: string | null;
  saveEdit: (payload: Record<string, unknown>) => Promise<void>;
  closeEdit: () => void;
  sampleCountWarning: string | null;
  sampleCountText: string;
}

export default function BatchMetadataSection({
  isAdmin,
  locked,
  editOpen,
  startEdit,
  batch,
  savingEdit,
  editError,
  saveEdit,
  closeEdit,
  sampleCountWarning,
  sampleCountText,
}: Props) {
  return (
    <>
      <div className={cardCls}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-mono font-bold text-white tracking-widest">
            DATA PENCATATAN
          </h3>
          <div className="flex items-center gap-2">
            <p className="text-[11px] font-mono text-white/45">
              Unduh metadata bersifat opsional — data form tampil di sini.
            </p>
            {isAdmin && !locked && !editOpen && (
              <button type="button" onClick={startEdit} className={btnGhost}>
                <PencilIcon className="w-3.5 h-3.5" aria-hidden="true" />
                Edit data
              </button>
            )}
          </div>
        </div>

        {editOpen && (
          <BatchEditForm
            batch={batch}
            saving={savingEdit}
            error={editError}
            onSave={saveEdit}
            onCancel={closeEdit}
          />
        )}

        {!editOpen && (
          <>
            <div>
              <p className="text-[11px] font-mono font-bold tracking-widest uppercase text-cyan-300/80">
                Pengadaan
              </p>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
                <DataPair
                  label="Tanggal dan jam berangkat (WIB)"
                  value={
                    batch.departedAtUtc
                      ? dtFmt.format(new Date(batch.departedAtUtc))
                      : "—"
                  }
                />
                <DataPair
                  label="Suhu cool box saat berangkat (°C)"
                  value={numWithWarning(
                    batch.coolerTempDepartureC,
                    coolerTempWarning(batch.coolerTempDepartureC),
                  )}
                />
                <DataPair
                  label="Jenis sumber"
                  value={SOURCE_LABEL[batch.sourceType] ?? batch.sourceType}
                />
                <DataPair label="Lokasi pembelian" value={batch.marketSource} />
              </dl>
            </div>

            <div>
              <p className="text-[11px] font-mono font-bold tracking-widest uppercase text-cyan-300/80">
                Kondisi &amp; Dokumentasi
              </p>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
                <DataPair
                  label="Tanggal dan jam beli (WIB)"
                  value={dtFmt.format(new Date(batch.procuredAtUtc))}
                />
                <DataPair
                  label="Suhu cool box saat di pasar (°C)"
                  value={numWithWarning(
                    batch.coolerTempMarketC,
                    coolerTempWarning(batch.coolerTempMarketC),
                  )}
                />
                <DataPair
                  label="Kondisi awal udang"
                  value={
                    CONDITION_LABEL[batch.initialCondition] ??
                    batch.initialCondition
                  }
                />
                <DataPair
                  label="Jenis udang"
                  value={
                    batch.shrimpType
                      ? batch.shrimpType === "vaname"
                        ? "Vaname"
                        : "Windu"
                      : "Belum tercatat"
                  }
                />
                <DataPair
                  label="Jumlah udang keseluruhan (ekor)"
                  value={numWithWarning(
                    batch.shrimpCount,
                    shrimpCountWarning(batch.shrimpCount),
                  )}
                />
                <DataPair
                  label="Berat total udang (gram)"
                  value={num(batch.totalWeightG)}
                />
                <DataPair
                  label="Suhu awal udang (°C)"
                  value={num(batch.initialTempC)}
                />
                <DataPair
                  label="Panjang udang (cm)"
                  value={num(batch.shrimpLengthCm)}
                />
              </dl>
              <p className="text-[11px] font-mono text-white/40 mt-1.5">
                Foto kondisi awal tampil di kartu Foto Dokumentasi di bawah.
              </p>
            </div>

            <div>
              <p className="text-[11px] font-mono font-bold tracking-widest uppercase text-cyan-300/80">
                Pengelompokan
              </p>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
                <DataPair
                  label="Tanggal dan jam tiba di lab (WIB)"
                  value={dtFmt.format(new Date(batch.arrivedAtUtc))}
                />
                <DataPair
                  label="Suhu cool box saat di lab (°C)"
                  value={numWithWarning(
                    batch.coolerTempLabC,
                    coolerTempWarning(batch.coolerTempLabC),
                  )}
                />
                <DataPair
                  label="Jumlah udang per sesi (ekor)"
                  value={
                    sampleCountWarning ? (
                      <>
                        {sampleCountText}{" "}
                        <span
                          role="status"
                          className="block text-[11px] font-normal text-amber-200"
                        >
                          {sampleCountWarning}
                        </span>
                      </>
                    ) : (
                      sampleCountText
                    )
                  }
                />
                <DataPair
                  label="Temuan visual udang"
                  value={
                    new Set(batch.sampleGroups.map((g) => g.visualCheck))
                      .size === 1
                      ? VISUAL_LABEL[batch.sampleGroups[0]?.visualCheck]
                      : batch.sampleGroups
                          .map(
                            (g) =>
                              `${g.storageCondition === "cold" ? "SD" : "SR"}: ${VISUAL_LABEL[g.visualCheck]}`,
                          )
                          .join("; ") || "—"
                  }
                />
                <DataPair
                  label="Durasi beli ke tiba"
                  value={durationText(batch.procuredAtUtc, batch.arrivedAtUtc)}
                />
              </dl>
            </div>
          </>
        )}
      </div>
    </>
  );
}
