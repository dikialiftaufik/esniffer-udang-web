"use client";

import { useCallback, useEffect, useState } from "react";
import type { ApiFetch } from "../client/batch-draft.ts";
import { batchToFormValues, buildPatch, editErrors } from "../model/batch-edit.ts";
import { shrimpRowCount, stepOfField, type WizardErrors } from "../model/batch-wizard.ts";
import { defaults, type FormValues } from "../model/wizard-state.ts";
import type { BatchDetail } from "../model/view-types.ts";
import type { SavedSession } from "../components/wizard/SessionObservationEditor";
import { useStageValues } from "./useStageValues.ts";

export type EditStatus = "idle" | "saving" | "saved" | "nothing" | "needsReason" | "confirmShrink" | "conflict";

export function useBatchEdit(apiFetch: ApiFetch, batchId: string) {
  const [batch, setBatch] = useState<BatchDetail | null>(null);
  const [initial, setInitial] = useState<FormValues>(defaults);
  const [values, setValues] = useState<FormValues>(defaults);
  const [errors, setErrors] = useState<WizardErrors>({});
  const [error, setError] = useState("");
  const [status, setStatus] = useState<EditStatus>("idle");
  const [reason, setReason] = useState("");
  const [step, setStep] = useState(0);
  const [dirty, setDirty] = useState(false);
  // Naik tiap data dimuat ulang supaya editor sesi memakai nilai server.
  const [generation, setGeneration] = useState(0);

  const fetchBatch = useCallback(async (): Promise<BatchDetail> => {
    const res = await apiFetch(`/api/v1/batches/${encodeURIComponent(batchId)}`);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error?.message ?? `HTTP ${res.status}`);
    return body.data;
  }, [apiFetch, batchId]);

  const load = useCallback(
    () =>
      fetchBatch().then(
        (data) => {
          const next = batchToFormValues(data);
          setBatch(data);
          setInitial(next);
          setValues(next);
          setErrors({});
          setError("");
          setDirty(false);
          setGeneration((n) => n + 1);
        },
        (err: Error) => setError(err.message),
      ),
    [fetchBatch],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const edits = useStageValues({
    setValues,
    setErrors,
    onDirty: () => {
      setDirty(true);
      setStatus("idle");
    },
  });

  const save = async (confirmedShrink = false) => {
    if (!batch || status === "saving") return;
    const found = editErrors(initial, values);
    if (Object.keys(found).length) {
      setErrors(found);
      setStep(stepOfField(Object.keys(found)[0]));
      return;
    }
    const patch = buildPatch(initial, values);
    if (!Object.keys(patch).length) return setStatus("nothing");
    if (batch.lockedAt && !reason.trim()) return setStatus("needsReason");
    const count = shrimpRowCount(values.shrimpCount);
    if (!confirmedShrink && count && count < batch.shrimpCount) return setStatus("confirmShrink");
    setStatus("saving");
    setError("");
    try {
      const res = await apiFetch(`/api/v1/batches/${encodeURIComponent(batchId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...patch,
          baseRevisionId: batch.revisionId ?? null,
          ...(batch.lockedAt ? { correctionReason: reason.trim() } : {}),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error?.message ?? `HTTP ${res.status}`);
        setStatus(res.status === 409 ? "conflict" : "idle");
        return;
      }
      await load();
      setReason("");
      setStatus("saved");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan.");
      setStatus("idle");
    }
  };

  return {
    batch,
    values,
    errors,
    error,
    status,
    reason,
    setReason,
    step,
    setStep,
    dirty,
    ...edits,
    save,
    cancelShrink: () => setStatus("idle"),
    /** Muat ulang atas permintaan pengguna: isian diganti data terbaru. */
    reload: () => {
      setStatus("idle");
      return load();
    },
    generation,
    /**
     * Sesi tersimpan setelah server memeriksa revisinya, jadi revisi boleh maju
     * tanpa memuat ulang: isian tahap 1–3 tetap berpijak pada data yang sama.
     */
    applySession: ({ revisionId, sessionId, ...saved }: SavedSession) =>
      setBatch((current) =>
        current && {
          ...current,
          revisionId,
          sampleGroups: current.sampleGroups.map((group) => ({
            ...group,
            sessions: group.sessions.map((s) => (s.sessionId === sessionId ? { ...s, ...saved } : s)),
          })),
        },
      ),
  };
}
