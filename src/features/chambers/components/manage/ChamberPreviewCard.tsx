"use client";

import { chamberDisplayName } from "../../../../client/i18n/chamber-name";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { BUTTON, BUTTON_ACTION } from "../../../../components/ui/controls";
import {
  INSET_BOX,
  SECTION_SUBTITLE,
  SECTION_TITLE,
  SUMMARY_CARD,
} from "../../../../components/ui/form-styles";
import { SectionMotion } from "../../../../components/ui/MotionPrimitives";
import { formatMqttTopic } from "../../client/chamber-management";

export interface ChamberPreviewCardProps {
  mode: "create" | "edit";
  code: string;
  name: string;
  deviceId: string | null;
  isActive: boolean;
  existingNames?: string[];
  hasChanges?: boolean;
  isSaving: boolean;
  submitLabel: string;
  onCancel: () => void;
}

/**
 * Kartu samping kanan: "Pratinjau" (Tambah) atau "Ringkasan" (Edit).
 * Memperlihatkan pratinjau pil navigasi (saat tambah), rincian kode/nama/
 * perangkat/topik MQTT/status publikasi, serta tombol simpan & batal.
 */
export default function ChamberPreviewCard({
  mode,
  code,
  name,
  deviceId,
  isActive,
  existingNames = [],
  hasChanges = true,
  isSaving,
  submitLabel,
  onCancel,
}: ChamberPreviewCardProps) {
  const { t } = useI18n();
  const cleanCode = code.trim().toUpperCase() || "—";
  const cleanName = name.trim() || "—";
  const cleanDevice = deviceId?.trim() || null;
  const topic = formatMqttTopic(cleanDevice);

  return (
    <SectionMotion delay={0.08} className={`${SUMMARY_CARD} xl:sticky xl:top-4`}>
      <div className="flex flex-col gap-1">
        <h2 className={SECTION_TITLE}>
          {t(mode === "create" ? "chambers.previewTitle" : "chambers.summaryTitle")}
        </h2>
        <p className={SECTION_SUBTITLE}>
          {t(
            mode === "create"
              ? "chambers.previewSubtitle"
              : "chambers.summarySubtitle",
          )}
        </p>
      </div>

      {mode === "create" && (
        <div className="flex flex-wrap gap-2">
          {existingNames.slice(0, 4).map((existing) => (
            <span
              key={existing}
              className="inline-flex h-8 items-center rounded-full border border-[var(--bd)] bg-[var(--inp)] px-3 text-xs font-semibold leading-4 text-[var(--mu)]"
            >
              {chamberDisplayName(existing, t)}
            </span>
          ))}
          {isActive && (
            <span className="inline-flex h-8 items-center rounded-full border border-[var(--navontx)] bg-[var(--navon)] px-3 text-xs font-semibold leading-4 text-[var(--navontx)]">
              {cleanName} · {t("chambers.newTag")}
            </span>
          )}
        </div>
      )}

      <dl className="m-0 flex flex-col gap-3 border-t border-[var(--bd)] pt-4 text-sm leading-5">
        <div className="flex items-baseline justify-between gap-4">
          <dt className="shrink-0 text-[var(--mu)]">{t("chambers.summary.code")}</dt>
          <dd className="v2-mono m-0 min-w-0 truncate text-right font-semibold text-[var(--tx)]">
            {cleanCode}
          </dd>
        </div>

        <div className="flex items-baseline justify-between gap-4">
          <dt className="shrink-0 text-[var(--mu)]">{t("chambers.summary.name")}</dt>
          <dd className="m-0 min-w-0 truncate text-right font-semibold text-[var(--tx)]">
            {cleanName}
          </dd>
        </div>

        <div className="flex items-baseline justify-between gap-4">
          <dt className="shrink-0 text-[var(--mu)]">
            {t("chambers.summary.device")}
          </dt>
          <dd className="v2-mono m-0 min-w-0 truncate text-right font-semibold text-[var(--tx)]">
            {cleanDevice || "—"}
          </dd>
        </div>

        <div className="flex items-baseline justify-between gap-4">
          <dt className="shrink-0 text-[var(--mu)]">
            {t("chambers.summary.mqttTopic")}
          </dt>
          <dd className="v2-mono m-0 min-w-0 break-all text-right text-xs font-medium leading-4 text-[var(--tx)]">
            {topic}
          </dd>
        </div>

        <div className="flex items-baseline justify-between gap-4">
          <dt className="shrink-0 text-[var(--mu)]">
            {t("chambers.summary.publicNav")}
          </dt>
          <dd className="m-0 text-right font-semibold text-[var(--tx)]">
            {t(isActive ? "chambers.active" : "chambers.hidden")}
          </dd>
        </div>
      </dl>

      {mode === "edit" && !hasChanges && (
        <p className={`${INSET_BOX} m-0 py-2.5 text-sm leading-5 text-[var(--mu)]`}>
          {t("chambers.noChangesYet")}
        </p>
      )}

      <div className="flex flex-col gap-2 border-t border-[var(--bd)] pt-4">
        <button
          type="submit"
          disabled={isSaving || (mode === "edit" && !hasChanges)}
          className={`${BUTTON_ACTION} w-full`}
        >
          {isSaving ? t("chambers.saving") : submitLabel}
        </button>
        <button
          type="button"
          disabled={isSaving}
          onClick={onCancel}
          className={`${BUTTON} w-full`}
        >
          {t("chambers.cancel")}
        </button>
      </div>
    </SectionMotion>
  );
}
