"use client";

import type { RefObject } from "react";
import { useI18n } from "../../../client/i18n/I18nProvider";
import { Icon } from "../../../components/shell/dashboard/icons";
import {
  BUTTON,
  BUTTON_ACTION,
  CONTROL_ICON,
} from "../../../components/ui/controls";
import {
  FIELD_ERROR,
  FIELD_HINT,
  FIELD_INPUT,
  FIELD_LABEL,
  FORM_CARD,
} from "../../../components/ui/form-styles";
import { SectionMotion } from "../../../components/ui/MotionPrimitives";
import { OPERATOR_MAX_LENGTH } from "../client/AuthProvider";
import type { ProfileFieldErrors, ProfileFormValues } from "../model/profile-form";

export interface ProfileIdentityCardProps {
  values: ProfileFormValues;
  email: string;
  roleLabel: string;
  initialLetter: string;
  avatarUrl: string | null;
  avatarError: string | null;
  errors: ProfileFieldErrors;
  fileInputRef: RefObject<HTMLInputElement | null>;
  fullNameRef: RefObject<HTMLInputElement | null>;
  phoneRef: RefObject<HTMLInputElement | null>;
  onAvatarChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveAvatar: () => void;
  onChangeField: <K extends keyof ProfileFormValues>(
    field: K,
    value: ProfileFormValues[K],
  ) => void;
  onBlurField: (field: keyof ProfileFormValues) => void;
}

/** Kartu 1 halaman Edit Profil: foto profil (pratinjau lokal) & data akun. */
export default function ProfileIdentityCard({
  values,
  email,
  roleLabel,
  initialLetter,
  avatarUrl,
  avatarError,
  errors,
  fileInputRef,
  fullNameRef,
  phoneRef,
  onAvatarChange,
  onRemoveAvatar,
  onChangeField,
  onBlurField,
}: ProfileIdentityCardProps) {
  const { t } = useI18n();

  return (
    <SectionMotion delay={0.03} className={FORM_CARD}>
      <div className="flex flex-col gap-4 md:flex-row md:items-center">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--av)] text-2xl font-bold leading-8 text-[var(--avtx)]">
          {avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={avatarUrl}
              alt={t("profile.avatarAlt")}
              width={64}
              height={64}
              className="h-16 w-16 object-cover"
            />
          ) : (
            <span aria-hidden="true">{initialLetter}</span>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={onAvatarChange}
              aria-label={t("profile.changePhoto")}
              className="sr-only"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className={BUTTON_ACTION}
            >
              <Icon name="camera" size={CONTROL_ICON} />
              {t("profile.changePhoto")}
            </button>
            <button
              type="button"
              onClick={onRemoveAvatar}
              disabled={!avatarUrl}
              className={BUTTON}
            >
              <Icon name="trash" size={CONTROL_ICON} />
              {t("profile.removePhoto")}
            </button>
          </div>
          <p className={FIELD_HINT}>{t("profile.photoHint")}</p>
          {avatarError && (
            <p role="alert" className={FIELD_ERROR}>
              {avatarError}
            </p>
          )}
          {avatarUrl && (
            <p className={FIELD_HINT}>{t("profile.photoLocalNote")}</p>
          )}
        </div>
      </div>

      <div className="border-t border-[var(--bd)]" />

      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <label htmlFor="profile-full-name" className={FIELD_LABEL}>
            {t("profile.fullName")}
            <span aria-hidden="true" className="text-[var(--danger)]">
              *
            </span>
          </label>
          <input
            ref={fullNameRef}
            id="profile-full-name"
            name="fullName"
            type="text"
            required
            maxLength={OPERATOR_MAX_LENGTH}
            autoComplete="name"
            placeholder={t("profile.fullNamePlaceholder")}
            value={values.fullName}
            onChange={(e) => onChangeField("fullName", e.target.value)}
            onBlur={() => onBlurField("fullName")}
            aria-invalid={errors.fullName ? true : undefined}
            aria-describedby={
              errors.fullName ? "profile-full-name-err" : undefined
            }
            className={FIELD_INPUT}
          />
          {errors.fullName && (
            <p id="profile-full-name-err" role="alert" className={FIELD_ERROR}>
              {t(errors.fullName, { max: OPERATOR_MAX_LENGTH })}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="profile-email" className={FIELD_LABEL}>
            {t("profile.email")}
          </label>
          <input
            id="profile-email"
            name="email"
            type="email"
            readOnly
            autoComplete="email"
            value={email}
            aria-describedby="profile-email-hint"
            className={FIELD_INPUT}
          />
          <p
            id="profile-email-hint"
            className={`${FIELD_HINT} inline-flex items-center gap-1`}
          >
            <Icon name="lock" size={14} />
            <span>{t("profile.emailLocked")}</span>
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="profile-phone" className={FIELD_LABEL}>
            {t("profile.phone")}
          </label>
          <input
            ref={phoneRef}
            id="profile-phone"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder={t("profile.phonePlaceholder")}
            value={values.phone}
            onChange={(e) => onChangeField("phone", e.target.value)}
            onBlur={() => onBlurField("phone")}
            aria-invalid={errors.phone ? true : undefined}
            aria-describedby={
              errors.phone
                ? "profile-phone-err profile-phone-hint"
                : "profile-phone-hint"
            }
            className={FIELD_INPUT}
          />
          {errors.phone && (
            <p id="profile-phone-err" role="alert" className={FIELD_ERROR}>
              {t(errors.phone)}
            </p>
          )}
          <p id="profile-phone-hint" className={FIELD_HINT}>
            {t("profile.phoneHint")}
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="profile-role" className={FIELD_LABEL}>
            {t("profile.role")}
          </label>
          <input
            id="profile-role"
            name="role"
            type="text"
            readOnly
            value={roleLabel}
            className={FIELD_INPUT}
          />
        </div>
      </div>
    </SectionMotion>
  );
}
