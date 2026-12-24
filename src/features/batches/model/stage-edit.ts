/** Model halaman Edit tahap: isian awal dari sesi tersimpan dan apa saja yang berubah. */
import { parseWibInput } from "../../../shared/time/wib-input.ts";
import { wibDateTimeLocal } from "../../../shared/time/datetime.ts";
import { observationRowCount, observationTempMean } from "./batch-wizard.ts";
import { defaultCaption } from "./wizard-view.ts";
import type { PhotoItem, SessionItem } from "./view-types.ts";
import type { PhotoSlot } from "./wizard-testing.ts";

/** Nomor slot dari caption bawaan: udang 1..n, berat = 0; null = foto lain. */
export function slotOf(caption: string, rows: number): number | null {
  const match = /^(suhu|berat)-udang(\d+)-/.exec(caption.trim().toLowerCase());
  if (!match) return null;
  if (match[1] === "berat") return 0;
  const no = Number(match[2]);
  return no >= 1 && no <= rows ? no : null;
}

export interface StageForm {
  startTimeWib: string;
  durationMinutes: string;
  temps: string[];
  weight: string;
  /** Hanya untuk sesi lama yang tidak menyimpan suhu per udang. */
  mean: string;
  /** Satu per udang lalu berat; `preview` berisi foto tersimpan atau pilihan baru. */
  slots: PhotoSlot[];
  /** Foto tahap di luar slot. */
  others: PhotoItem[];
}

export interface StageBaseline {
  form: StageForm;
  /** Foto tersimpan per slot, urutan sama dengan `form.slots`. */
  photos: (PhotoItem | null)[];
  startedAtUtc: string | null;
  endedAtUtc: string | null;
}

const minutesBetween = (start: string | null, end: string | null) =>
  start && end ? String(Math.round((Date.parse(end) - Date.parse(start)) / 60_000)) : "";

export function stageBaseline(
  session: SessionItem,
  shrimpCount: number,
  storage: "room_temp" | "cold",
  stage: number,
  photos: PhotoItem[],
): StageBaseline {
  const rows = observationRowCount(shrimpCount);
  const stored = session.shrimpTemps ?? [];
  const bySlot = [...Array.from({ length: rows }, (_, i) => i + 1), 0].map(
    (slot) => photos.find((p) => slotOf(p.caption, rows) === slot) ?? null,
  );
  return {
    photos: bySlot,
    startedAtUtc: session.startedAtUtc ?? null,
    endedAtUtc: session.endedAtUtc ?? null,
    form: {
      startTimeWib: session.startedAtUtc ? wibDateTimeLocal(new Date(session.startedAtUtc)) : "",
      durationMinutes: minutesBetween(session.startedAtUtc ?? null, session.endedAtUtc ?? null),
      temps: Array.from({ length: rows }, (_, i) => (stored[i] === undefined ? "" : String(stored[i]))),
      weight: session.shrimpWeightG === null ? "" : String(session.shrimpWeightG),
      mean: !stored.length && session.shrimpTempC !== null ? String(session.shrimpTempC) : "",
      slots: bySlot.map((photo, i) => ({
        file: null,
        preview: photo ? `/${photo.url}` : "",
        caption:
          photo?.caption ??
          defaultCaption(i < rows ? "suhu" : "berat", i < rows ? i + 1 : 1, storage, stage),
      })),
      others: photos.filter((p) => !bySlot.includes(p)),
    },
  };
}

/** Akhir tahap yang belum lewat; longgar 1 menit untuk selisih jam perangkat. */
export const endsInFuture = (end: Date): boolean => end.getTime() > Date.now() + 60_000;

/** Waktu baru untuk PATCH; kosong bila mulai dan durasi tidak disentuh. */
export function timePatch(base: StageBaseline, form: StageForm) {
  const startChanged = form.startTimeWib !== base.form.startTimeWib;
  const durationChanged = form.durationMinutes !== base.form.durationMinutes;
  if (!startChanged && !durationChanged) return { patch: {}, end: null, invalid: false };
  const stored = base.startedAtUtc ? new Date(base.startedAtUtc) : null;
  const start = startChanged ? parseWibInput(form.startTimeWib).date : stored;
  // Durasi yang tidak diubah dipertahankan sampai ke detiknya.
  const length = durationChanged
    ? Number(form.durationMinutes) * 60_000
    : stored && base.endedAtUtc
      ? Date.parse(base.endedAtUtc) - stored.getTime()
      : NaN;
  // Aturan yang sama dijaga server (`session/server/correction.ts`).
  if (!start || !(length >= 60_000 && length <= 7_200_000)) return { patch: {}, end: null, invalid: true };
  const end = new Date(start.getTime() + length);
  return {
    patch: { startedAtUtc: start.toISOString(), endedAtUtc: end.toISOString() },
    end,
    invalid: false,
  };
}

/** Nilai observasi yang berubah, dalam bentuk yang diterima PATCH sesi. */
export function valuePatch(base: StageForm, form: StageForm) {
  const tempsChanged = form.temps.join("|") !== base.temps.join("|");
  const cleared = tempsChanged && form.temps.every((v) => v.trim() === "");
  const meanChanged = !tempsChanged && form.mean !== base.mean;
  const patch = {
    ...(cleared
      ? { shrimpTempC: null }
      : tempsChanged
        ? { shrimpTemps: form.temps.map(Number) }
        : meanChanged
          ? { shrimpTempC: form.mean.trim() === "" ? null : Number(form.mean) }
          : {}),
    ...(form.weight !== base.weight
      ? { shrimpWeightG: form.weight.trim() === "" ? null : Number(form.weight) }
      : {}),
  };
  const grams = Number(form.weight);
  return {
    patch,
    meanChanged,
    missingTemps: tempsChanged && !cleared && observationTempMean(form.temps, form.temps.length) === null,
    badWeight: form.weight !== base.weight && form.weight.trim() !== "" && !(grams > 0 && grams <= 2000),
  };
}

/** Perubahan foto: keterangan saja, unggahan baru, dan foto lama yang dilepas. */
export function photoChanges(base: StageBaseline, form: StageForm, extras: { file: File; caption: string }[]) {
  const captions: { url: string; caption: string }[] = [];
  const uploads: { file: File; caption: string }[] = [];
  const removals: string[] = [];
  form.slots.forEach((slot, i) => {
    const old = base.photos[i];
    if (slot.file) {
      uploads.push({ file: slot.file, caption: slot.caption.trim() });
      if (old) removals.push(old.url);
    } else if (old && !slot.preview) removals.push(old.url);
    else if (old && slot.caption !== old.caption) captions.push({ url: old.url, caption: slot.caption.trim() });
  });
  for (const old of base.form.others) {
    const now = form.others.find((p) => p.url === old.url);
    if (!now) removals.push(old.url);
    else if (now.caption !== old.caption) captions.push({ url: old.url, caption: now.caption.trim() });
  }
  uploads.push(...extras.map((x) => ({ file: x.file, caption: x.caption.trim() })));
  return {
    captions,
    uploads,
    removals,
    missingCaption: [...captions, ...uploads].some((x) => !x.caption),
  };
}
