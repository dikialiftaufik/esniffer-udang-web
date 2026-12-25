"use client";

import { useState } from "react";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { Icon } from "../../../../components/shell/dashboard/icons";
import { CONTROL_ICON } from "../../../../components/ui/controls";
import {
  FIELD_ERROR,
  FIELD_HINT,
  FIELD_INPUT,
  FIELD_LABEL,
  INSET_BOX,
  OPTIONAL_BADGE,
} from "../../../../components/ui/form-styles";
import SelectField from "../../../../components/ui/SelectField";
import {
  formatMqttTopic,
  generateDevicePassword,
  type AvailableDeviceItem,
  type ChamberErrorKey,
  type ChamberFormErrors,
} from "../../client/chamber-management";

export interface NewDeviceFieldsProps {
  mqttDeviceId: string;
  deviceName: string;
  devicePassword: string;
  errors: ChamberFormErrors;
  onChangeMqttId: (v: string) => void;
  onChangeDeviceName: (v: string) => void;
  onChangePassword: (v: string) => void;
  onBlurField: (field: "newMqttDeviceId" | "newDevicePassword") => void;
}

/** Form pendaftaran perangkat ESP32 baru (ID, nama opsional, password + acak). */
export function NewDeviceFields({
  mqttDeviceId,
  deviceName,
  devicePassword,
  errors,
  onChangeMqttId,
  onChangeDeviceName,
  onChangePassword,
  onBlurField,
}: NewDeviceFieldsProps) {
  const { t } = useI18n();
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <label htmlFor="chamber-mqtt-id" className={FIELD_LABEL}>
            {t("chambers.device.mqttId")}
            <span aria-hidden="true" className="text-[var(--danger)]">
              *
            </span>
          </label>
          <input
            id="chamber-mqtt-id"
            name="mqttDeviceId"
            type="text"
            required
            maxLength={64}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder={t("chambers.device.mqttIdPlaceholder")}
            value={mqttDeviceId}
            onChange={(e) => onChangeMqttId(e.target.value)}
            onBlur={() => onBlurField("newMqttDeviceId")}
            aria-invalid={errors.newMqttDeviceId ? true : undefined}
            aria-describedby="chamber-mqtt-topic"
            className={`${FIELD_INPUT} v2-mono`}
          />
          {errors.newMqttDeviceId && (
            <p role="alert" className={FIELD_ERROR}>
              {t(errors.newMqttDeviceId)}
            </p>
          )}
          <p id="chamber-mqtt-topic" className={FIELD_HINT}>
            {t("chambers.device.mqttTopicPrefix")}{" "}
            <span className="v2-mono font-semibold text-[var(--navontx)]">
              {formatMqttTopic(mqttDeviceId)}
            </span>
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="chamber-device-name" className={FIELD_LABEL}>
            {t("chambers.device.name")}
            <span className={OPTIONAL_BADGE}>{t("chambers.optional")}</span>
          </label>
          <input
            id="chamber-device-name"
            name="deviceName"
            type="text"
            maxLength={100}
            placeholder={t("chambers.device.namePlaceholder")}
            value={deviceName}
            onChange={(e) => onChangeDeviceName(e.target.value)}
            aria-describedby="chamber-device-name-hint"
            className={FIELD_INPUT}
          />
          <p id="chamber-device-name-hint" className={FIELD_HINT}>
            {t("chambers.device.nameHint")}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="chamber-device-password" className={FIELD_LABEL}>
            {t("chambers.device.password")}
            <span aria-hidden="true" className="text-[var(--danger)]">
              *
            </span>
          </label>
          <button
            type="button"
            onClick={() => onChangePassword(generateDevicePassword(16))}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold leading-4 text-[var(--navontx)] hover:bg-[var(--hov)]"
          >
            <Icon name="shuffle" size={14} />
            {t("chambers.device.randomizePassword")}
          </button>
        </div>

        <div className="relative">
          <input
            id="chamber-device-password"
            name="devicePassword"
            type={showPassword ? "text" : "password"}
            required
            autoComplete="new-password"
            spellCheck={false}
            placeholder={t("chambers.device.passwordPlaceholder")}
            value={devicePassword}
            onChange={(e) => onChangePassword(e.target.value)}
            onBlur={() => onBlurField("newDevicePassword")}
            aria-invalid={errors.newDevicePassword ? true : undefined}
            aria-describedby="chamber-device-password-hint"
            className={`${FIELD_INPUT} v2-mono pr-10`}
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-pressed={showPassword}
            aria-label={t(
              showPassword ? "profile.hidePassword" : "profile.showPassword",
            )}
            title={t(
              showPassword ? "profile.hidePassword" : "profile.showPassword",
            )}
            className="absolute right-1 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-[var(--mu)] hover:bg-[var(--hov)] hover:text-[var(--tx)]"
          >
            <Icon
              name={showPassword ? "eyeOff" : "eye"}
              size={CONTROL_ICON}
            />
          </button>
        </div>
        {errors.newDevicePassword && (
          <p role="alert" className={FIELD_ERROR}>
            {t(errors.newDevicePassword)}
          </p>
        )}
        <p id="chamber-device-password-hint" className={FIELD_HINT}>
          {t("chambers.device.passwordHint")}
        </p>
      </div>
    </div>
  );
}

/** Pemilih perangkat terdaftar memakai `SelectField` (tanpa `<select>` bawaan). */
export function ExistingDevicePicker({
  devices,
  isLoading,
  selectedDeviceId,
  error,
  onChange,
}: {
  devices: readonly AvailableDeviceItem[];
  isLoading: boolean;
  selectedDeviceId: string;
  error?: ChamberErrorKey;
  onChange: (deviceId: string) => void;
}) {
  const { t } = useI18n();

  if (isLoading) {
    return <p className={`${INSET_BOX} m-0 text-sm text-[var(--mu)]`}>{t("chambers.device.loading")}</p>;
  }

  if (devices.length === 0) {
    return <p className={`${INSET_BOX} m-0 text-sm text-[var(--mu)]`}>{t("chambers.device.noneAvailable")}</p>;
  }

  const options = devices.map((d) => {
    const suffix = d.activeAssignment?.chamber
      ? ` (${d.activeAssignment.chamber.code})`
      : "";
    return [d.id, `${d.mqttDeviceId} · ${d.name}${suffix}`] as const;
  });

  return (
    <div className="flex flex-col gap-2">
      <span id="chamber-existing-device-label" className={FIELD_LABEL}>
        {t("chambers.device.selectRegistered")}
        <span aria-hidden="true" className="text-[var(--danger)]">
          *
        </span>
      </span>
      <SelectField
        id="chamber-existing-device"
        labelledBy="chamber-existing-device-label"
        value={selectedDeviceId}
        options={options}
        invalid={Boolean(error)}
        onChange={onChange}
      />
      {error && (
        <p role="alert" className={FIELD_ERROR}>
          {t(error)}
        </p>
      )}
    </div>
  );
}
