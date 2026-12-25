"use client";

import Link from "next/link";
import { useState } from "react";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { Icon } from "../../../../components/shell/dashboard/icons";
import {
  BUTTON,
  BUTTON_ACTION,
  CONTROL_ICON,
} from "../../../../components/ui/controls";
import {
  FORM_CARD,
  INSET_BOX,
  SECTION_SUBTITLE,
  SECTION_TITLE,
} from "../../../../components/ui/form-styles";
import { SectionMotion } from "../../../../components/ui/MotionPrimitives";
import SuccessCheck from "../../../../components/ui/SuccessCheck";
import { formatMqttTopic } from "../../client/chamber-management";

export interface CreatedChamberResult {
  code: string;
  name: string;
  mqttDeviceId: string | null;
  devicePassword?: string;
  mqttProvisioned?: boolean;
  mqttMessage?: string | null;
}

/**
 * Tampilan berhasil setelah menambah ruang deteksi, termasuk kredensial MQTT
 * sekali tampil bila perangkat ESP32 baru ikut didaftarkan.
 */
export default function CreatedCredentialsCard({
  result,
}: {
  result: CreatedChamberResult;
}) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!result.devicePassword) return;
    try {
      await navigator.clipboard.writeText(result.devicePassword);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard tidak tersedia pada beberapa konteks non-HTTPS.
    }
  };

  return (
    <SectionMotion className={`${FORM_CARD} max-w-2xl`}>
      <div className="flex items-center gap-4">
        <SuccessCheck size="lg" />
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className={SECTION_TITLE}>
            {t("chambers.created.title", { name: result.name })}
          </h2>
          <p className={SECTION_SUBTITLE}>
            {t("chambers.created.subtitle", { code: result.code })}
          </p>
        </div>
      </div>

      {result.mqttDeviceId && (
        <div className={`${INSET_BOX} flex flex-col gap-3`}>
          <p className="m-0 text-sm font-semibold leading-5 text-[var(--tx)]">
            {t("chambers.created.mqttTitle")}
          </p>

          <dl className="m-0 flex flex-col gap-2 text-sm leading-5">
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-[var(--mu)]">{t("chambers.device.mqttId")}</dt>
              <dd className="v2-mono m-0 font-semibold text-[var(--tx)]">
                {result.mqttDeviceId}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-[var(--mu)]">
                {t("chambers.summary.mqttTopic")}
              </dt>
              <dd className="v2-mono m-0 break-all text-right font-semibold text-[var(--navontx)]">
                {formatMqttTopic(result.mqttDeviceId)}
              </dd>
            </div>
            {result.devicePassword && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <dt className="text-[var(--mu)]">
                  {t("chambers.device.password")}
                </dt>
                <dd className="m-0 flex items-center gap-2">
                  <code className="v2-mono rounded-lg border border-[var(--bd)] bg-[var(--inp)] px-2.5 py-1 text-xs font-semibold text-[var(--tx)]">
                    {result.devicePassword}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className={BUTTON}
                  >
                    <Icon
                      name={copied ? "check" : "copy"}
                      size={CONTROL_ICON}
                    />
                    {t(copied ? "chambers.created.copied" : "chambers.created.copy")}
                  </button>
                </dd>
              </div>
            )}
          </dl>

          {result.mqttMessage && (
            <p className="m-0 text-xs leading-4 text-[var(--mu)]">
              {result.mqttMessage}
            </p>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Link
          href={`/chamber/${encodeURIComponent(result.code)}`}
          className={BUTTON_ACTION}
        >
          <Icon name="grid" size={CONTROL_ICON} />
          {t("chambers.openDashboard")}
        </Link>
        <Link href="/chambers" className={BUTTON}>
          <Icon name="arrowLeft" size={CONTROL_ICON} />
          {t("chambers.backToList")}
        </Link>
      </div>
    </SectionMotion>
  );
}
