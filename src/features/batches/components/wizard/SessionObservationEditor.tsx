"use client";

import { useEffect, useState } from "react";
import { errorText } from "../../../../client/i18n/error-text.ts";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { BUTTON, BUTTON_PRIMARY } from "../../../../components/ui/controls";
import type { ApiFetch } from "../../client/batch-draft.ts";
import { observationRowCount, observationTempMean } from "../../model/batch-wizard.ts";
import type { SessionItem } from "../../model/view-types.ts";
import { BOX, ERROR, HINT, INPUT, LABEL, SUBTITLE, WARNING } from "./styles.ts";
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
  locked,
  apiFetch,
  baseRevisionId,
  onSaved,
  onConflict,
  onDirty,
}: {
  session: SessionItem;
  shrimpCount: number;
  /** Kelompok atau sesi terkunci: koreksi wajib beralasan. */
  locked: boolean;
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
  }));
  const [conflict, setConflict] = useState(false);
  const [temps, setTemps] = useState(baseline.temps);
  const [weight, setWeight] = useState(baseline.weight);
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState<{ tone: "error" | "ok"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const id = `session-${session.sessionId}`;
  const changed = temps.join("|") !== baseline.temps.join("|") || weight !== baseline.weight;
  const { sessionId } = session;

  useEffect(() => {
    onDirty?.(sessionId, changed);
    return () => onDirty?.(sessionId, false);
  }, [changed, sessionId, onDirty]);

  const save = async () => {
    const tempsChanged = temps.join("|") !== baseline.temps.join("|");
    const weightChanged = weight !== baseline.weight;
    const fail = (text: string) => setMessage({ tone: "error", text });
    if (!tempsChanged && !weightChanged) return fail(t("wizard.edit.nothing"));
    if (tempsChanged && temps.some((v) => v.trim() === "")) return fail(t("wizard.edit.allTemps"));
    if (locked && !reason.trim()) return fail(t("wizard.edit.reasonRequired"));
    setBusy(true);
    setMessage(null);
    try {
      const res = await apiFetch(`/api/v1/sessions/${encodeURIComponent(session.sessionId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(tempsChanged ? { shrimpTemps: temps.map(Number) } : {}),
          ...(weightChanged ? { shrimpWeightG: weight.trim() === "" ? null : Number(weight) } : {}),
          ...(locked ? { correctionReason: reason.trim() } : {}),
          baseRevisionId,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 409) setConflict(true);
      if (!res.ok) return fail(body.error?.message ?? `HTTP ${res.status}`);
      setBaseline({ temps, weight });
      setMessage({ tone: "ok", text: t("wizard.edit.saved") });
      onSaved({
        revisionId: body.data?.revisionId ?? null,
        sessionId: session.sessionId,
        shrimpTemps: tempsChanged ? temps.map(Number) : stored,
        shrimpTempC: tempsChanged ? observationTempMean(temps, temps.length) : session.shrimpTempC,
        shrimpWeightG: weight.trim() === "" ? null : Number(weight),
      });
    } catch (err) {
      fail(err instanceof Error ? err.message : "Gagal menyimpan.");
    } finally {
      setBusy(false);
    }
  };

  const number = (label: string, value: string, onChange: (value: string) => void, key: string) => (
    <label key={key} className="flex min-w-0 flex-col gap-2">
      <span className={LABEL}>{label}</span>
      <input type="number" step="any" lang="en" inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} className={INPUT} />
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
      {!stored.length && session.shrimpTempC !== null && (
        <p className={HINT}>{t("wizard.edit.legacyMean", { value: session.shrimpTempC })}</p>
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
        {number(t("wizard.field.totalWeight"), weight, setWeight, `${id}-weight`)}
      </div>
      {locked && (
        <label className="flex flex-col gap-2">
          <span className={LABEL}>{t("wizard.edit.reason")}</span>
          <input type="text" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} className={INPUT} />
          <span className={WARNING}>{t("wizard.edit.locked")}</span>
        </label>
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
        {busy ? t("wizard.saving") : t("wizard.edit.saveSession", { code: session.timepointCode })}
      </button>
    </form>
  );
}
