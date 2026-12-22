"use client";

import React from "react";
import { TIMEPOINT_SEQUENCES } from "../../../shared/dataset/dataset.ts";
import { WIB_TIME_ZONE } from "../../../shared/time/datetime.ts";
export const SR_TIMEPOINTS = TIMEPOINT_SEQUENCES.room_temp;

export const SD_TIMEPOINTS = TIMEPOINT_SEQUENCES.cold;

export /**
 * Durasi bawaan sesi baru. Satu sumber angka: form tahap ke-N yang mengisi
 * `durationMinutes`, sesi baru memakai angka ini sampai operator mengubahnya.
 */
const DEFAULT_DURATION_MINS = 15;

export const DEFAULT_DURATION_SECONDS = DEFAULT_DURATION_MINS * 60;

export const cardCls =
  "p-5 rounded-2xl bg-white/10 backdrop-blur-lg border border-white/20 space-y-3";

export const btnPrimary =
  "px-4 py-2 min-h-[44px] rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 text-xs font-mono font-bold tracking-wider transition-all disabled:opacity-50";

export const btnGhost =
  "px-4 py-2 min-h-[44px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 text-xs font-mono font-bold transition-all disabled:opacity-50";

export /** Tombol ikon tidak teks: cukup target sentuh 42px, tetap ring fokus. */
const btnAksi =
  "w-[42px] h-[42px] rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-white/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/70";

/** Waktu 24 jam di kedua bahasa. */
const INTL = { id: "id-ID", en: "en-GB" } as const;
type Lang = keyof typeof INTL;

/** Tanggal + jam WIB (UTC+7) — input wizard memakai datetime-local WIB. */
export const formatWhen = (locale: Lang, date: Date) =>
  new Intl.DateTimeFormat(INTL[locale], {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: WIB_TIME_ZONE,
  }).format(date);

const numFmt = (locale: Lang, digits = 1) =>
  new Intl.NumberFormat(INTL[locale], { maximumFractionDigits: digits });

export const EM_DASH = "—";

export const num = (v: number | null | undefined, unit = "", locale: Lang = "id") =>
  v === null || v === undefined ? EM_DASH : `${numFmt(locale).format(v)}${unit}`;

export /**
 * Nilai angka dengan penanda amber bila menyimpang dari acuan protokol
 * (suhu cool box 0–4 °C, jumlah udang 1–10 ekor). Data yang tersimpan tidak
 * diubah — penanda ini murni informasi saat membaca/mengoreksi batch.
 */
const numWithWarning = (
  v: number | null | undefined,
    warning: string | null,
  unit = "",
  locale: Lang = "id",
) => {
  const text = num(v, unit, locale);
  if (!warning) return text;
  return (
    <>
      {text}{" "}
      <span
        role="status"
        className="block text-[11px] font-normal text-amber-200"
      >
        {warning}
      </span>
    </>
  );
};

/** Tabel riwayat boleh 2 desimal (sensor suhu 0,25 langkah). */
export const tabelNum = (v: number, locale: Lang = "id") => numFmt(locale, 2).format(v);

export /** Durasi beli→tiba: menit bila <1 jam, jam berpecahan desimal bila ≥1 jam. */
const durationText = (procuredIso: string, arrivedIso: string, locale: Lang = "id") => {
  const minutes = Math.round(
    (Date.parse(arrivedIso) - Date.parse(procuredIso)) / 60_000,
  );
    if (minutes < 60) return `${minutes} ${locale === "en" ? "min" : "menit"}`;
  return `${numFmt(locale).format(minutes / 60)} ${locale === "en" ? "h" : "jam"}`;
};

export /**
 * Pasangan label–nilai: label kecil redup di atas, nilai terang & lebih besar
 * di bawah — hierarki baca jelas, nilai kosong ("—") diredupkan agar mata
 * melompati kolom kosong.
 */
function DataPair({ label, value }: { label: string; value: React.ReactNode }) {
  const empty = value === EM_DASH;
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-mono text-white/55 leading-snug">
        {label}
      </dt>
      <dd
        className={`text-sm font-mono font-semibold leading-snug break-words ${
          empty ? "text-white/30" : "text-white"
        }`}
      >
        {value}
      </dd>
    </div>
  );
}
