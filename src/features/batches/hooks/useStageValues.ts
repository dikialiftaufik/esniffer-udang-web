"use client";

import type { Dispatch, SetStateAction } from "react";
import { shrimpRowCount, type WizardErrors } from "../model/batch-wizard.ts";
import { padRows, type FormValues } from "../model/wizard-state.ts";

/** Perubahan isian tahap 1–3, dipakai mode buat dan edit. */
export function useStageValues({
  setValues,
  setErrors,
  onDirty,
}: {
  setValues: Dispatch<SetStateAction<FormValues>>;
  setErrors: Dispatch<SetStateAction<WizardErrors>>;
  onDirty: () => void;
}) {
  const drop = (keys: string[]) =>
    setErrors((previous) => Object.fromEntries(Object.entries(previous).filter(([key]) => !keys.includes(key))));

  const change = (patch: Partial<FormValues>) => {
    onDirty();
    setValues((v) => ({ ...v, ...patch }));
    drop(Object.keys(patch));
  };

  /**
   * Jumlah ekor menentukan banyaknya baris pengukuran yang dipakai. Dipanggil
   * tiap ketikan ("10" lewat "1"), jadi daftar hanya boleh bertambah: baris di
   * atas jumlah saat ini disimpan, tapi tidak dirender maupun dikirim.
   */
  const setCount = (value: string) => {
    onDirty();
    setValues((v) => {
      const count = shrimpRowCount(value);
      return count === 0
        ? { ...v, shrimpCount: value }
        : {
            ...v,
            shrimpCount: value,
            shrimpTemperatures: padRows(v.shrimpTemperatures, count),
            shrimpLengths: padRows(v.shrimpLengths, count),
          };
    });
    drop(["shrimpCount"]);
  };

  /** Satu baris pengukuran berubah: simpan nilainya dan hapus error baris itu saja. */
  const setRow = (index: number, patch: { temperature?: string; length?: string; visual?: string }) => {
    onDirty();
    const set = (rows: readonly string[], value: string | undefined) => {
      if (value === undefined) return [...rows];
      const next = padRows(rows, index + 1);
      next[index] = value;
      return next;
    };
    setValues((v) => ({
      ...v,
      shrimpTemperatures: set(v.shrimpTemperatures, patch.temperature),
      shrimpLengths: set(v.shrimpLengths, patch.length),
      shrimpVisuals: set(v.shrimpVisuals, patch.visual),
    }));
    const names = { temperature: "shrimpTemp", length: "shrimpLength", visual: "shrimpVisual" };
    drop(Object.keys(patch).map((key) => `${names[key as keyof typeof names]}-${index + 1}`));
  };

  return { drop, change, setCount, setRow };
}
