"use client";

import { useEffect, useState } from "react";
import { errorText } from "../../../../client/i18n/error-text.ts";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import ConfirmModal from "../../../../components/ui/ConfirmModal";
import { Icon } from "../../../../components/shell/dashboard/icons";
import { BUTTON, BUTTON_PRIMARY, CONTROL_ICON } from "../../../../components/ui/controls";
import type { ApiFetch } from "../../client/batch-draft.ts";
import { observationRowCount, observationTempMean } from "../../model/batch-wizard.ts";
import type { SessionItem } from "../../model/view-types.ts";
import { BOX, ERROR, HINT, INPUT, LABEL, SUBTITLE } from "./styles.ts";
import SuccessCheck from "../../../../components/ui/SuccessCheck";

export interface SavedSession {
  revisionId: string | null;
  sessionId: string;
  shrimpTemps: number[];
  shrimpTempC: number | null;
  shrimpWeightG: number | null;
}

/** Koreksi suhu per udang dan berat satu sesi. Foto dikelola di detail kelompok. */
export default function SessionObservationEditor({
  session,
  shrimpCount,
  apiFetch,
  baseRevisionId,
  onSaved,
  onConflict,
  onDirty,
}: {
  session: SessionItem;
  shrimpCount: number;
  apiFetch: ApiFetch;
  /** Revisi kelompok saat data ini dimuat; server menolak bila sudah berubah. */
  baseRevisionId: string | null;
  onSaved: (saved: SavedSession) => void;
  onConflict: () => void;
  onDirty?: (sessionId: string, dirty: boolean) => void;
}) {
  const { t, locale } = useI18n();
  const rows = observationRowCount(shrimpCount);
  const stored = session.shrimpTemps ?? [];
  const [baseline, setBaseline] = useState(() => ({
    temps: Array.from({ length: rows }, (_, i) => (stored[i] === undefined ? "" : String(stored[i]))),
    weight: session.shrimpWeightG === null ? "" : String(session.shrimpWeightG),
    // Sesi lama hanya menyimpan rata-rata, yang dikoreksi langsung.
    mean: !stored.length && session.shrimpTempC !== null ? String(session.shrimpTempC) : "",
  }));
  const [legacyMean] = useState(() => baseline.mean !== "");
  const [conflict, setConflict] = useState(false);
  const [temps, setTemps] = useState(baseline.temps);
  const [weight, setWeight] = useState(baseline.weight);
  const [mean, setMean] = useState(baseline.mean);
  const [message, setMessage] = useState<{ tone: "error" | "ok"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const id = `session-${session.sessionId}`;
  const changed =
    temps.join("|") !== baseline.temps.join("|") || weight !== baseline.weight || mean !== baseline.mean;
  const { sessionId } = session;

  useEffect(() => {
    onDirty?.(sessionId, changed);
    return () => onDirty?.(sessionId, false);
  }, [changed, sessionId, onDirty]);

  const save = async (confirmed = false): Promise<boolean> => {
    const tempsChanged = temps.join("|") !== baseline.temps.join("|");
    const weightChanged = weight !== baseline.weight;
    const meanChanged = !tempsChanged && mean !== baseline.mean;
    const fail = (text: string) => {
      setMessage({ tone: "error", text });
      return false;
    };
    if (!tempsChanged && !weightChanged && !meanChanged) return fail(t("wizard.edit.nothing"));
    // Semua baris dikosongkan = hapus suhu tahap ini; sebagian kosong = belum lengkap.
    const cleared = tempsChanged && temps.every((v) => v.trim() === "");
    if (tempsChanged && !cleared && temps.some((v) => v.trim() === "")) return fail(t("wizard.edit.allTemps"));
    const grams = Number(weight);
    if (weightChanged && weight.trim() !== "" && !(grams > 0 && grams <= 2000)) return fail(t("wizard.error.weight"));
    const meanValue = mean.trim() === "" ? null : Number(mean);
    const nextTemps = cleared ? [] : temps.map(Number);
    // Server menghapus suhu per udang bila rata-ratanya diganti langsung.
    if (meanChanged && !confirmed && baseline.temps.some((v) => v.trim() !== "")) {
      setMessage(null);
      setConfirming(true);
      return false;
    }
    setBusy(true);
    setMessage(null);
    try {
      const res = await apiFetch(`/api/v1/sessions/${encodeURIComponent(session.sessionId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(cleared ? { shrimpTempC: null } : tempsChanged ? { shrimpTemps: nextTemps } : {}),
          ...(meanChanged ? { shrimpTempC: meanValue } : {}),
          ...(weightChanged ? { shrimpWeightG: weight.trim() === "" ? null : Number(weight) } : {}),
          baseRevisionId,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 409) setConflict(true);
      if (!res.ok) return fail(body.error?.message ?? `HTTP ${res.status}`);
      // Samakan isian dengan yang tersimpan: rata-rata baru menghapus rincian, dan sebaliknya.
      const savedTemps = meanChanged ? temps.map(() => "") : temps;
      const newMean = tempsChanged && !cleared ? observationTempMean(temps, temps.length) : null;
      const savedMean = tempsChanged ? (newMean === null ? "" : String(newMean)) : mean;
      setTemps(savedTemps);
      setMean(savedMean);
      setBaseline({ temps: savedTemps, weight, mean: savedMean });
      // Sesudah konfirmasi, centang di dialog sudah menjadi umpan baliknya.
      if (!confirmed) setMessage({ tone: "ok", text: t("wizard.edit.saved") });
      onSaved({
        revisionId: body.data?.revisionId ?? null,
        sessionId: session.sessionId,
        shrimpTemps: tempsChanged ? nextTemps : meanChanged ? [] : stored,
        shrimpTempC: tempsChanged
          ? cleared ? null : observationTempMean(temps, temps.length)
          : meanChanged ? meanValue : session.shrimpTempC,
        shrimpWeightG: weight.trim() === "" ? null : Number(weight),
      });
      return true;
    } catch (err) {
      return fail(err instanceof Error ? err.message : "Gagal menyimpan.");
    } finally {
      setBusy(false);
    }
  };

  const number = (label: string, value: string, onChange: (value: string) => void, key: string, example = "27.5") => (
    <label key={key} className="flex min-w-0 flex-col gap-2">
      <span className={LABEL}>{label}</span>
      <input type="number" step="any" lang="en" inputMode="decimal" placeholder={t("wizard.measure.example", { value: example })} value={value} onChange={(e) => onChange(e.target.value)} className={INPUT} />
    </label>
  );

  return (
    <form
      className={BOX}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <h3 className={SUBTITLE}>{t("wizard.session.heading", { code: session.timepointCode })}</h3>
      {legacyMean && (
        <p className={HINT}>{t("wizard.edit.legacyMean", { value: session.shrimpTempC ?? "—" })}</p>
      )}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {temps.map((value, i) =>
          number(
            t("wizard.row.temp", { n: i + 1 }),
            value,
            (next) => setTemps((all) => all.map((x, j) => (j === i ? next : x))),
            `${id}-${i}`,
          ),
        )}
        {number(t("wizard.field.totalWeight"), weight, setWeight, `${id}-weight`, "478.5")}
        {legacyMean && number(t("wizard.rows.meanTemp"), mean, setMean, `${id}-mean`)}
      </div>
      {confirming && (
        <ConfirmModal
          title={t("capture.mean.title")}
          message={t("capture.mean.message")}
          confirmLabel={t("capture.mean.confirm")}
          cancelLabel={t("detail.cancel")}
          successMessage={t("wizard.edit.saved")}
          error={message?.tone === "error" ? errorText(locale, message.text) : null}
          onConfirm={() => save(true)}
          onCancel={() => setConfirming(false)}
        />
      )}
      {message && (
        <p role={message.tone === "error" ? "alert" : "status"} className={message.tone === "error" ? ERROR : `${HINT} flex items-center gap-2`}>
          {message.tone === "ok" && <SuccessCheck size="sm" />}
          {errorText(locale, message.text)}
        </p>
      )}
      {conflict && (
        <button type="button" className={`${BUTTON} self-start`} onClick={onConflict}>
          {t("wizard.draft.reload")}
        </button>
      )}
      <button type="submit" disabled={busy} className={`${BUTTON_PRIMARY} self-start`}>
        <Icon name="check" size={CONTROL_ICON} />
        {busy ? t("wizard.saving") : t("wizard.edit.saveSession", { code: session.timepointCode })}
      </button>
    </form>
  );
}
