/** Isian tahap pengujian wizard. Fungsi murni. */
import { defaultCaption, flattenSlots } from "./wizard-view.ts";
import { observationRowCount } from "./batch-wizard.ts";
import type { GroupItem, SessionItem, SessionModalState } from "./view-types.ts";

export interface PhotoSlot {
  file: File | null;
  caption: string;
  preview: string;
}

export interface TestForm {
  captureMode: "live" | "time_range";
  startTimeWib: string;
  durationMinutes: string;
  temps: string[];
  weight: string;
  /** Satu foto per udang, lalu satu foto berat total di akhir. */
  slots: PhotoSlot[];
}

export function newTestForm(group: GroupItem, stage = 1): TestForm {
  const rows = observationRowCount(group.sampleShrimpCount);
  const storage = group.storageCondition === "cold" ? "cold" : "room_temp";
  const slot = (caption: string): PhotoSlot => ({ file: null, caption, preview: "" });
  return {
    captureMode: "live",
    startTimeWib: "",
    durationMinutes: "15",
    temps: Array.from({ length: rows }, () => ""),
    weight: "",
    slots: [
      ...Array.from({ length: rows }, (_, i) => slot(defaultCaption("suhu", i + 1, storage, stage))),
      slot(defaultCaption("berat", 1, storage, stage)),
    ],
  };
}

export function toSessionForm(
  form: TestForm,
  group: GroupItem,
  chamberId: string,
  timepointCode = "H0",
): SessionModalState {
  return {
    captureMode: form.captureMode,
    startTimeWib: form.startTimeWib,
    groupId: group.groupId,
    chamberId,
    timepointCode,
    durationMinutes: Number(form.durationMinutes),
    shrimpTemps: form.temps,
    shrimpWeightG: form.weight,
    ...flattenSlots(form.slots),
    photoPreviews: [],
    err: null,
    busy: false,
  };
}

export function existingSession(group: GroupItem): SessionItem | null {
  // Sesi tak lengkap tetap menempati H0: server menolak H0 kedua.
  return group.sessions.find((s) => s.status !== "incomplete") ?? group.sessions[0] ?? null;
}
