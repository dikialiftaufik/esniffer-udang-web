"use client";

import { useI18n } from "../../../client/i18n/I18nProvider";
import { CameraIcon, GalleryIcon } from "../../../components/ui/icons";
import { PHOTO_ACCEPT } from "../../../shared/dataset/dataset.ts";

/**
 * Dua kontrol bersama untuk semua input foto batch (wizard, unggah detail
 * batch, foto tahap sesi):
 *
 * - `PhotoSourcePicker`: `capture` memaksa kamera terbuka langsung dan tidak
 *   bisa dibatalkan pengguna, jadi tombol kamera hanya dirender di layar
 *   sempit (ponsel) lewat `md:hidden`. Desktop cukup satu tombol yang membuka
 *   pemilih berkas biasa. Tombol galeri sengaja tanpa `capture` supaya
 *   pengguna ponsel bisa memilih foto yang sudah ada.
 *   Kamera ponsel mengembalikan SATU foto per pengambilan, jadi `onFiles`
 *   bisa terpanggil berkali-kali; pemanggil wajib MENAMBAHKAN berkas ke daftar,
 *   bukan menggantinya, supaya foto sebelumnya tidak hilang.
 * - `CaptionGuide`: panduan format caption, satu tempat agar tidak menyimpang
 *   antarhalaman.
 */

const sourceBtnCls =
  "inline-flex items-center gap-1.5 min-h-11 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white/85 text-xs font-mono font-semibold cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-emerald-400";

export function PhotoSourcePicker({
  id,
  onFiles,
  multiple = true,
}: {
  id: string;
  onFiles: (list: FileList | null, input: HTMLInputElement) => void;
  multiple?: boolean;
}) {
  const { t } = useI18n();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        id={`${id}-gallery`}
        type="file"
        accept={PHOTO_ACCEPT}
        multiple={multiple}
        onChange={(e) => {
          onFiles(e.currentTarget.files, e.currentTarget);
          // Kosongkan setelah dipakai: tanpa ini memilih berkas yang sama dua kali
          // tidak memicu onChange, dan pratinjau terasa "tidak jalan".
          e.currentTarget.value = "";
        }}
        className="sr-only"
      />
      <label htmlFor={`${id}-gallery`} className={sourceBtnCls}>
        <GalleryIcon className="w-4 h-4" />
        {t("detail.picker.gallery")}
      </label>
      <input
        id={`${id}-camera`}
        type="file"
        accept={PHOTO_ACCEPT}
        capture="environment"
        // Tanpa `multiple`: kamera ponsel memang mengembalikan satu foto per
        // pengambilan, dan `multiple` + `capture` membuat sebagian penjelajah
        // iOS membuka galeri, bukan kamera.
        onChange={(e) => {
          onFiles(e.currentTarget.files, e.currentTarget);
          e.currentTarget.value = "";
        }}
        className="sr-only"
      />
      <label htmlFor={`${id}-camera`} className={`${sourceBtnCls} md:hidden`}>
        <CameraIcon className="w-4 h-4" />
        {t("detail.picker.camera")}
      </label>
    </div>
  );
}

const codeCls = "px-1 py-0.5 rounded bg-black/35 text-cyan-200 font-mono";
const guideTextCls = "text-[11px] font-mono text-white/70 leading-relaxed";

export function CaptionGuide() {
  const { t } = useI18n();
  return (
    <div className="rounded-xl bg-cyan-950/30 border border-cyan-400/25 px-3 py-2 space-y-1">
      <p className="text-[11px] font-mono text-cyan-100">
        {t("detail.guide.format")}{" "}
        <code className={codeCls}>
          kegiatan-udang&lt;no&gt;-tahap&lt;no&gt;-sr/sd
        </code>
      </p>
      <p className={guideTextCls}>
        {t("detail.guide.example")} <code className={codeCls}>suhu-udang1-tahap1-sr</code> — {t("detail.guide.meaning")}
      </p>
      <p className={guideTextCls}>
        <strong className="text-white/85">sr</strong> = {t("detail.guide.sr")},{" "}
        <strong className="text-white/85">sd</strong> = {t("detail.guide.sd")}. {t("detail.guide.noStage")}{" "}
        <code className={codeCls}>kegiatan-udang&lt;no&gt;</code>, {t("detail.guide.eg")}{" "}
        <code className={codeCls}>berat-udang1</code>.
      </p>
    </div>
  );
}

/** Placeholder seragam untuk kolom caption. */
export const CAPTION_PLACEHOLDER = "suhu-udang1-tahap1-sr";
