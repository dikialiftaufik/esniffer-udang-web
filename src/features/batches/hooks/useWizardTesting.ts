"use client";

import { useCallback, useEffect, useState } from "react";
import { parseWibInput } from "../../../shared/time/wib-input.ts";
import type { AuthUser } from "../../auth/client/AuthProvider";
import type { ApiFetch } from "../client/batch-draft.ts";
import { existingSession, newTestForm, toSessionForm, type TestForm } from "../model/wizard-testing.ts";
import { prepState } from "../model/wizard-view.ts";
import type { BatchDetail, DeviceItem, GroupItem, SessionModalState } from "../model/view-types.ts";
import { useBatchCalibration } from "./useBatchCalibration.ts";
import { useSessionModal } from "./useSessionModal.ts";
import { useStageLifecycle } from "./useStageLifecycle.ts";

export interface Chamber {
  id: string;
  code: string;
  name: string;
}

export type DataCheck = "checking" | "found" | "missing" | "failed" | "room" | null;

async function getData(apiFetch: ApiFetch, url: string) {
  const res = await apiFetch(url);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error?.message ?? `HTTP ${res.status}`);
  return body.data;
}

/** Dipakai halaman Ambil data; wizard tidak mengisinya. */
export interface WizardTestingOptions {
  /** Nomor tahap untuk caption bawaan (wizard: selalu 1). */
  stageFor?: (group: GroupItem) => number;
  notify?: (message: string) => void;
  openResult?: (sessionId: string, message: string) => void;
  openEdit?: (sessionId: string, message: string) => void;
}

/** Data dan aksi tahap 4–5 untuk kelompok yang sudah tersimpan. */
export function useWizardTesting(
  apiFetch: ApiFetch,
  user: AuthUser | null,
  batchId: string | null,
  options: WizardTestingOptions = {},
) {
  const [batch, setBatch] = useState<BatchDetail | null>(null);
  const [chambers, setChambers] = useState<Chamber[]>([]);
  const [devices, setDevices] = useState<DeviceItem[]>([]);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [forms, setForms] = useState<Record<string, TestForm>>({});
  const [dataCheck, setDataCheck] = useState<DataCheck>(null);
  const [version, setVersion] = useState(0);
  const [, setBusy] = useState(false);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    if (!batchId) return;
    let alive = true;
    Promise.all([
      getData(apiFetch, `/api/v1/batches/${encodeURIComponent(batchId)}`),
      getData(apiFetch, "/api/v1/chambers?active=true&limit=50"),
      getData(apiFetch, "/api/v1/devices?limit=100"),
    ])
      .then(([detail, rooms, found]) => {
        if (!alive) return;
        setBatch(detail);
        setChambers(rooms.map((c: Chamber) => ({ id: c.id, code: c.code, name: c.name || c.code })));
        setDevices(
          found.map((d: { id: string; mqttDeviceId?: string; name?: string; activeAssignment?: { chamber?: { id: string } | null } | null }) => ({
            id: d.id,
            mqttDeviceId: d.mqttDeviceId ?? "",
            name: d.name ?? "",
            chamberId: d.activeAssignment?.chamber?.id ?? null,
          })),
        );
        setLoadError("");
      })
      .catch((err: Error) => {
        if (alive) setLoadError(err.message);
      });
    return () => {
      alive = false;
    };
  }, [apiFetch, batchId, version]);

  const calibration = useBatchCalibration({ batch, user, batchId: batchId ?? "", setError, apiFetch });

  const callJson = async (url: string, payload: unknown) => {
    const res = await apiFetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error?.message ?? `HTTP ${res.status}`);
    return body.data && { ...body.data, _meta: body.meta };
  };

  const session = useSessionModal({
    batch,
    batchId: batchId ?? "",
    apiFetch,
    callJson,
    setError,
    notify: options.notify ?? (() => {}),
    refresh,
    calibRun: calibration.calibRun,
    nowMs: calibration.nowMs,
    openResult: options.openResult,
    openEdit: options.openEdit,
  });
  // Tahap yang durasinya habis diselesaikan juga dari halaman ini.
  useStageLifecycle({
    batch,
    apiFetch,
    callJson,
    setBusy,
    setError,
    notify: () => {},
    refresh,
    nowMs: calibration.nowMs,
    isAdmin: user?.role === "ADMIN",
  });

  const groupFor = (storage: "room_temp" | "cold"): GroupItem | null =>
    batch?.sampleGroups.find((g) => g.storageCondition === storage) ?? null;

  const blank = (group: GroupItem) => newTestForm(group, options.stageFor?.(group));

  const formFor = (group: GroupItem): TestForm => forms[group.groupId] ?? blank(group);

  const changeForm = (group: GroupItem, patch: (form: TestForm) => Partial<TestForm>) => {
    setForms((all) => {
      const form = all[group.groupId] ?? blank(group);
      return { ...all, [group.groupId]: { ...form, ...patch(form) } };
    });
    setDataCheck(null);
    session.setSessionModal(null);
  };

  const prepFor = (group: GroupItem) =>
    prepState({
      chamberSaved: Boolean(group.chamberId),
      run: calibration.calibRun[group.groupId] ?? null,
      nowMs: calibration.nowMs,
    });

  /** Memilih ruang langsung disimpan; kalibrasi ruang sebelumnya tidak berlaku lagi. */
  const chooseChamber = async (group: GroupItem, chamberId: string) => {
    setError(null);
    try {
      const res = await apiFetch(`/api/v1/groups/${encodeURIComponent(group.groupId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chamberId: chamberId || null, coldStorageMode: "chamber" }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return setError(body.error?.message ?? `HTTP ${res.status}`);
      if (calibration.calibRun[group.groupId]) await calibration.resetCalibration(group);
      refresh();
    } catch {
      setError("Gagal menghubungi server. Periksa koneksi lalu coba lagi.");
    }
  };

  /** `startTimeWib` diisi pemanggil yang menampilkan waktu bawaan di luar isian tersimpan. */
  const checkData = async (
    group: GroupItem,
    chamberId = group.chamberId,
    startTimeWib = formFor(group).startTimeWib,
  ) => {
    const form = formFor(group);
    const from = parseWibInput(startTimeWib).date;
    if (!chamberId) return setDataCheck("room");
    if (!from) return setDataCheck("failed");
    setDataCheck("checking");
    const to = new Date(from.getTime() + Number(form.durationMinutes) * 60_000);
    try {
      const rows = await getData(
        apiFetch,
        `/api/v1/chambers/${encodeURIComponent(chamberId)}/history?from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}&limit=1`,
      );
      setDataCheck(Array.isArray(rows) && rows.length ? "found" : "missing");
    } catch {
      setDataCheck("failed");
    }
  };

  /** Kirim satu isian tahap; `"photos"` = sesi tercipta tetapi fotonya gagal. */
  const save = async (form: SessionModalState) => {
    session.setSessionModal(form);
    setError(null);
    return session.handleSessionModalSubmit(form);
  };

  /**
   * Menyimpan sesi tahap ini. `"locked"` berarti persiapan belum selesai dan
   * tidak ada request yang dikirim.
   */
  const submit = async (group: GroupItem): Promise<"saved" | "locked" | "failed"> => {
    if (existingSession(group)) return "saved";
    const prep = prepFor(group);
    if (!prep.sessionEnabled || !group.chamberId) return "locked";
    const form = toSessionForm(formFor(group), group, group.chamberId);
    // Foto gagal: tetap di tahap ini agar galatnya terbaca.
    return (await save(form)) === true ? "saved" : "failed";
  };

  return {
    batch,
    chambers,
    devices,
    loadError,
    error,
    dataCheck,
    calibration,
    saving: session.sessionModal?.busy ?? false,
    formError: session.sessionModal?.err ?? null,
    reload: refresh,
    groupFor,
    formFor,
    changeForm,
    prepFor,
    chooseChamber,
    checkData,
    save,
    submit,
  };
}

export type WizardTesting = ReturnType<typeof useWizardTesting>;
