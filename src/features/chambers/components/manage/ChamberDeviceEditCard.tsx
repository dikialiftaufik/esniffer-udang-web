"use client";

import { useI18n } from "../../../../client/i18n/I18nProvider";
import { Icon } from "../../../../components/shell/dashboard/icons";
import { BUTTON, CONTROL_ICON } from "../../../../components/ui/controls";
import {
  FIELD_HINT,
  FIELD_INPUT,
  FIELD_LABEL,
  FORM_CARD,
  INSET_BOX,
  OPTIONAL_BADGE,
  SECTION_SUBTITLE,
  SECTION_TITLE,
} from "../../../../components/ui/form-styles";
import { PanelMotion, SectionMotion } from "../../../../components/ui/MotionPrimitives";
import {
  formatMqttTopic,
  type AvailableDeviceItem,
  type ChamberFormErrors,
  type EditChamberInput,
} from "../../client/chamber-management";
import ChamberStatusBadge from "./ChamberStatusBadge";
import { ExistingDevicePicker, NewDeviceFields } from "./DeviceFormFields";
import DeviceModeControl from "./DeviceModeControl";
import DeviceThumb from "./DeviceThumb";

export interface CurrentDeviceInfo {
  id: string;
  mqttDeviceId: string;
  name: string;
  connectionState: string;
}

export interface ChamberDeviceEditCardProps {
  currentDevice: CurrentDeviceInfo | null;
  devices: readonly AvailableDeviceItem[];
  form: EditChamberInput;
  errors: ChamberFormErrors;
  submitError: string | null;
  onUpdate: <K extends keyof EditChamberInput>(
    field: K,
    value: EditChamberInput[K],
  ) => void;
  onBlurField: (field: "newMqttDeviceId" | "newDevicePassword") => void;
}

/** Kartu 2 pada halaman Edit Ruang Deteksi: perangkat ESP32 terpasang & aksi ubah/lepas. */
export default function ChamberDeviceEditCard({
  currentDevice,
  devices,
  form,
  errors,
  submitError,
  onUpdate,
  onBlurField,
}: ChamberDeviceEditCardProps) {
  const { t } = useI18n();

  return (
    <SectionMotion delay={0.06} className={FORM_CARD}>
      <div className="flex items-center gap-3">
        <DeviceThumb />
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className={SECTION_TITLE}>{t("chambers.device.currentTitle")}</h2>
          <p className={SECTION_SUBTITLE}>
            {t("chambers.device.currentSubtitle")}
          </p>
        </div>
      </div>

      {currentDevice ? (
        <div
          className={`${INSET_BOX} flex flex-wrap items-center justify-between gap-3`}
        >
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="v2-mono text-sm font-bold leading-5 text-[var(--tx)]">
              {currentDevice.mqttDeviceId}
            </span>
            <span className="text-xs leading-4 text-[var(--mu)]">
              {t("chambers.device.mqttTopicPrefix")}{" "}
              <span className="v2-mono font-semibold text-[var(--navontx)]">
                {formatMqttTopic(currentDevice.mqttDeviceId)}
              </span>
            </span>
          </div>
          <ChamberStatusBadge
            isOnline={currentDevice.connectionState === "ONLINE"}
          />
        </div>
      ) : (
        <p className={`${INSET_BOX} m-0 text-sm text-[var(--mu)]`}>
          {t("page.noDevice")}
        </p>
      )}

      <DeviceModeControl
        layoutId="edit-device-mode"
        ariaLabel={t("chambers.device.currentTitle")}
        value={form.deviceMode}
        options={[
          { value: "keep", label: t("chambers.device.modeKeep") },
          { value: "replace", label: t("chambers.device.modeReplace") },
          { value: "detach", label: t("chambers.device.modeDetach") },
        ]}
        onChange={(mode) => onUpdate("deviceMode", mode)}
      />

      <PanelMotion panelKey={`${form.deviceMode}-${form.replaceSource}`}>
        {form.deviceMode === "keep" &&
          (currentDevice ? (
            <div className="flex flex-col gap-2">
              <label htmlFor="edit-current-device-name" className={FIELD_LABEL}>
                {t("chambers.device.name")}
                <span className={OPTIONAL_BADGE}>{t("chambers.optional")}</span>
              </label>
              <input
                id="edit-current-device-name"
                type="text"
                maxLength={100}
                placeholder={t("chambers.device.namePlaceholder")}
                value={form.currentDeviceName}
                onChange={(e) => onUpdate("currentDeviceName", e.target.value)}
                aria-describedby="edit-current-device-name-hint"
                className={FIELD_INPUT}
              />
              <p id="edit-current-device-name-hint" className={FIELD_HINT}>
                {t("chambers.device.nameHint")}
              </p>
            </div>
          ) : (
            <p className={`${INSET_BOX} m-0 text-sm text-[var(--mu)]`}>
              {t("chambers.device.keepNoneHint")}
            </p>
          ))}

        {form.deviceMode === "replace" && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={form.replaceSource === "existing"}
                onClick={() => onUpdate("replaceSource", "existing")}
                className={`${BUTTON} aria-pressed:border-[var(--navontx)] aria-pressed:bg-[var(--navon)] aria-pressed:text-[var(--navontx)]`}
              >
                {t("chambers.device.modeExisting", { count: devices.length })}
              </button>
              <button
                type="button"
                aria-pressed={form.replaceSource === "new"}
                onClick={() => onUpdate("replaceSource", "new")}
                className={`${BUTTON} aria-pressed:border-[var(--navontx)] aria-pressed:bg-[var(--navon)] aria-pressed:text-[var(--navontx)]`}
              >
                {t("chambers.device.modeNew")}
              </button>
            </div>

            {form.replaceSource === "existing" ? (
              <ExistingDevicePicker
                devices={devices}
                isLoading={false}
                selectedDeviceId={form.selectedDeviceId}
                error={errors.selectedDeviceId}
                onChange={(v) => onUpdate("selectedDeviceId", v)}
              />
            ) : (
              <NewDeviceFields
                mqttDeviceId={form.newMqttDeviceId}
                deviceName={form.newDeviceName}
                devicePassword={form.newDevicePassword}
                errors={errors}
                onChangeMqttId={(v) => onUpdate("newMqttDeviceId", v)}
                onChangeDeviceName={(v) => onUpdate("newDeviceName", v)}
                onChangePassword={(v) => onUpdate("newDevicePassword", v)}
                onBlurField={onBlurField}
              />
            )}
          </div>
        )}

        {form.deviceMode === "detach" && (
          <p className={`${INSET_BOX} m-0 text-sm text-[var(--mu)]`}>
            {t(
              currentDevice
                ? "chambers.device.detachNote"
                : "chambers.device.keepNoneHint",
            )}
          </p>
        )}
      </PanelMotion>

      {submitError && (
        <div
          role="alert"
          className={`${INSET_BOX} flex items-start gap-2 border-[var(--danger)] bg-[var(--dangerbg)] text-sm leading-5 text-[var(--danger)]`}
        >
          <Icon name="alert" size={CONTROL_ICON} className="mt-0.5" />
          <span>{submitError}</span>
        </div>
      )}
    </SectionMotion>
  );
}
