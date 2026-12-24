"use client";

import { errorText } from "../../../../client/i18n/error-text.ts";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import DateTimePicker from "../../../../components/ui/DateTimePicker";
import SelectField from "../../../../components/ui/SelectField";
import type { WizardErrors } from "../../model/batch-wizard.ts";
import { errorKey } from "../../model/wizard-view.ts";
import type { FormValues } from "../../model/wizard-state.ts";
import type { PhotoGroup } from "../BatchPhotoPicker";
import { ERROR, HINT, INPUT, LABEL, WARNING } from "./styles.ts";

export interface StagePhotos {
  key: number | string;
  initialCaptions: string[];
  initialFiles?: File[];
  error?: string;
  onChange: (photos: PhotoGroup) => void;
}

export interface StageProps {
  values: FormValues;
  errors: WizardErrors;
  change: (patch: Partial<FormValues>) => void;
  setCount: (value: string) => void;
  setRow: (index: number, patch: { temperature?: string; length?: string; visual?: string }) => void;
  mode: "create" | "edit";
  photos?: StagePhotos;
}

export default function WizardField({
  id,
  label,
  value,
  onChange,
  type = "text",
  options,
  optional,
  readOnly,
  error,
  warning,
  hint,
  example,
  wide,
}: {
  id: string;
  label: string;
  value: string;
  onChange?: (value: string) => void;
  type?: "text" | "email" | "number" | "datetime-local";
  /** Ada berarti pilihan tunggal (`SelectField`). */
  options?: ReadonlyArray<readonly [string, string]>;
  optional?: boolean;
  readOnly?: boolean;
  error?: string;
  warning?: string | null;
  hint?: string;
  /** Contoh angka untuk placeholder ("Contoh: 3.5"). */
  example?: string;
  wide?: boolean;
}) {
  const { t, locale } = useI18n();
  const key = error ? errorKey(error) : null;
  const message = key ? t(key) : error && errorText(locale, error);
  const described = [message && `${id}-error`, warning && `${id}-warning`, hint && `${id}-hint`]
    .filter(Boolean)
    .join(" ");
  const shared = {
    id,
    value,
    "aria-invalid": Boolean(message),
    "aria-describedby": described || undefined,
    className: INPUT,
  };
  return (
    <div className={`flex min-w-0 flex-col gap-2 ${wide ? "md:col-span-2" : ""}`}>
      <label id={`${id}-label`} htmlFor={id} className={LABEL}>
        {label}
        {!optional && !readOnly && <span aria-hidden="true" className="text-[var(--danger)]"> *</span>}
      </label>
      {type === "datetime-local" ? (
        <DateTimePicker
          id={id}
          value={value}
          onChange={(next) => onChange?.(next)}
          labelledBy={`${id}-label`}
          describedBy={described || undefined}
          invalid={Boolean(message)}
        />
      ) : options ? (
        <SelectField
          id={id}
          value={value}
          options={options}
          onChange={(next) => onChange?.(next)}
          labelledBy={`${id}-label`}
          describedBy={described || undefined}
          invalid={Boolean(message)}
        />
      ) : (
        <input
          {...shared}
          type={type}
          required={!optional && !readOnly}
          readOnly={readOnly}
          step={type === "number" ? "any" : undefined}
          inputMode={type === "number" ? "decimal" : undefined}
          lang={type === "number" ? "en" : undefined}
          placeholder={example && t("wizard.measure.example", { value: example })}
          onChange={(e) => onChange?.(e.target.value)}
        />
      )}
      {message && (
        <p id={`${id}-error`} role="alert" className={ERROR}>
          {message}
        </p>
      )}
      {warning && (
        <p id={`${id}-warning`} role="status" className={WARNING}>
          {warning}
        </p>
      )}
      {hint && (
        <p id={`${id}-hint`} className={HINT}>
          {hint}
        </p>
      )}
    </div>
  );
}
