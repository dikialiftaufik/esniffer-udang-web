"use client";

import { useState } from "react";
import { useI18n } from "../../../client/i18n/I18nProvider";
import { Icon } from "../../../components/shell/dashboard/icons";
import { CONTROL_ICON } from "../../../components/ui/controls";
import {
  FIELD_ERROR,
  FIELD_HINT,
  FIELD_INPUT,
  FIELD_LABEL,
} from "../../../components/ui/form-styles";

export interface PasswordFieldProps {
  id: string;
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  autoComplete: "current-password" | "new-password";
  hint?: string;
  error?: string;
  placeholder?: string;
}

/**
 * Kolom kata sandi dengan tombol tampilkan/sembunyikan yang aksesibel
 * (`aria-pressed`, `aria-label`, tanpa memblokir tempel/paste).
 */
export default function PasswordField({
  id,
  name,
  label,
  value,
  onChange,
  onBlur,
  autoComplete,
  hint,
  error,
  placeholder,
}: PasswordFieldProps) {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className={FIELD_LABEL}>
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          autoComplete={autoComplete}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`${FIELD_INPUT} pr-10`}
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-pressed={visible}
          aria-label={t(visible ? "profile.hidePassword" : "profile.showPassword")}
          title={t(visible ? "profile.hidePassword" : "profile.showPassword")}
          className="absolute right-1 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-[var(--mu)] hover:bg-[var(--hov)] hover:text-[var(--tx)]"
        >
          <Icon name={visible ? "eyeOff" : "eye"} size={CONTROL_ICON} />
        </button>
      </div>
      {error && (
        <p id={errorId} role="alert" className={FIELD_ERROR}>
          {error}
        </p>
      )}
      {hint && (
        <p id={hintId} className={FIELD_HINT}>
          {hint}
        </p>
      )}
    </div>
  );
}
