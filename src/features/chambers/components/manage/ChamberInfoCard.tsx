"use client";

import type { RefObject } from "react";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import {
  FIELD_ERROR,
  FIELD_HINT,
  FIELD_INPUT,
  FIELD_LABEL,
  FORM_CARD,
  INSET_BOX,
  OPTIONAL_BADGE,
  SECTION_SUBTITLE,
  SECTION_TITLE,
} from "../../../../components/ui/form-styles";
import { SectionMotion } from "../../../../components/ui/MotionPrimitives";
import type { ChamberFormErrors } from "../../client/chamber-management";

export interface ChamberInfoCardProps {
  mode: "create" | "edit";
  code: string;
  name: string;
  description: string;
  isActive: boolean;
  errors: ChamberFormErrors;
  codeRef?: RefObject<HTMLInputElement | null>;
  nameRef?: RefObject<HTMLInputElement | null>;
  onChangeCode?: (value: string) => void;
  onChangeName: (value: string) => void;
  onChangeDescription: (value: string) => void;
  onChangeActive: (value: boolean) => void;
  onBlurField: (field: "code" | "name" | "description") => void;
}

/**
 * Kartu 1 bersama untuk Tambah & Edit Ruang Deteksi:
 * Kode ruang deteksi, Nama tampilan, Deskripsi opsional, dan kotak navigasi publik.
 */
export default function ChamberInfoCard({
  mode,
  code,
  name,
  description,
  isActive,
  errors,
  codeRef,
  nameRef,
  onChangeCode,
  onChangeName,
  onChangeDescription,
  onChangeActive,
  onBlurField,
}: ChamberInfoCardProps) {
  const { t } = useI18n();
  const isEdit = mode === "edit";

  return (
    <SectionMotion delay={0.03} className={FORM_CARD}>
      <div className="flex flex-col gap-1">
        <h2 className={SECTION_TITLE}>{t("chambers.infoTitle")}</h2>
        <p className={SECTION_SUBTITLE}>{t("chambers.infoSubtitle")}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <label htmlFor="chamber-code" className={FIELD_LABEL}>
            {t("chambers.form.code")}
            {!isEdit && (
              <span aria-hidden="true" className="text-[var(--danger)]">
                *
              </span>
            )}
          </label>
          <input
            ref={codeRef}
            id="chamber-code"
            name="code"
            type="text"
            readOnly={isEdit}
            required={!isEdit}
            maxLength={32}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder={t("chambers.form.codePlaceholder")}
            value={code}
            onChange={(e) => onChangeCode?.(e.target.value)}
            onBlur={() => !isEdit && onBlurField("code")}
            aria-invalid={errors.code ? true : undefined}
            aria-describedby="chamber-code-hint"
            className={`${FIELD_INPUT} v2-mono`}
          />
          {errors.code && (
            <p role="alert" className={FIELD_ERROR}>
              {t(errors.code)}
            </p>
          )}
          <p id="chamber-code-hint" className={FIELD_HINT}>
            {t(
              isEdit ? "chambers.form.codeLockedHint" : "chambers.form.codeHint",
            )}
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="chamber-name" className={FIELD_LABEL}>
            {t("chambers.form.name")}
            <span aria-hidden="true" className="text-[var(--danger)]">
              *
            </span>
          </label>
          <input
            ref={nameRef}
            id="chamber-name"
            name="name"
            type="text"
            required
            maxLength={100}
            placeholder={t("chambers.form.namePlaceholder")}
            value={name}
            onChange={(e) => onChangeName(e.target.value)}
            onBlur={() => onBlurField("name")}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby="chamber-name-hint"
            className={FIELD_INPUT}
          />
          {errors.name && (
            <p role="alert" className={FIELD_ERROR}>
              {t(errors.name)}
            </p>
          )}
          <p id="chamber-name-hint" className={FIELD_HINT}>
            {t("chambers.form.nameHint")}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="chamber-description" className={FIELD_LABEL}>
          {t("chambers.form.description")}
          <span className={OPTIONAL_BADGE}>{t("chambers.optional")}</span>
        </label>
        <input
          id="chamber-description"
          name="description"
          type="text"
          maxLength={500}
          placeholder={t("chambers.form.descriptionPlaceholder")}
          value={description}
          onChange={(e) => onChangeDescription(e.target.value)}
          onBlur={() => onBlurField("description")}
          aria-invalid={errors.description ? true : undefined}
          aria-describedby="chamber-description-hint"
          className={FIELD_INPUT}
        />
        {errors.description && (
          <p role="alert" className={FIELD_ERROR}>
            {t(errors.description)}
          </p>
        )}
        <p id="chamber-description-hint" className={FIELD_HINT}>
          {t("chambers.form.descriptionHint")}
        </p>
      </div>

      <label
        htmlFor="chamber-is-active"
        className={`${INSET_BOX} flex cursor-pointer items-start gap-3`}
      >
        <input
          id="chamber-is-active"
          type="checkbox"
          checked={isActive}
          onChange={(e) => onChangeActive(e.target.checked)}
          className="ui-checkbox mt-0.5"
        />
        <span className="flex flex-col gap-0.5">
          <span className="text-sm font-semibold leading-5 text-[var(--tx)]">
            {t(
              isEdit
                ? "chambers.form.showInPublicNav"
                : "chambers.form.activateNow",
            )}
          </span>
          <span className="text-xs leading-4 text-[var(--mu)]">
            {t(
              isEdit
                ? "chambers.form.showInPublicNavHint"
                : "chambers.form.activateNowHint",
            )}
          </span>
        </span>
      </label>
    </SectionMotion>
  );
}
