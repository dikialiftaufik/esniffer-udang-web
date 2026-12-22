"use client";

import { useState } from "react";
import { chamberDisplayName } from "../../../../client/i18n/chamber-name.ts";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { BUTTON, BUTTON_ACTION } from "../../../../components/ui/controls";
import type { Chamber } from "../../hooks/useWizardTesting.ts";
import { BOX, GRID, HINT, INPUT, LABEL, SUBTITLE, WARNING } from "./styles.ts";

export const STEP_NUMBER =
  "flex h-8 w-8 shrink-0 items-center justify-center rounded-2xl bg-[var(--navontx)] text-sm font-bold leading-5 text-[var(--nav)]";

export default function ChamberStep({
  chambers,
  value,
  device,
  needsConfirm,
  onChoose,
}: {
  chambers: Chamber[];
  value: string;
  device: string | null;
  /** Ada kalibrasi yang akan hilang bila ruang diganti. */
  needsConfirm: boolean;
  onChoose: (chamberId: string) => void;
}) {
  const { t } = useI18n();
  const [pending, setPending] = useState<string | null>(null);
  return (
    <section className={BOX} aria-labelledby="chamber-title">
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className={STEP_NUMBER}>1</span>
        <h3 id="chamber-title" className={SUBTITLE}>{t("wizard.chamber.title")}</h3>
      </div>
      <div className={GRID}>
        <label className="flex min-w-0 flex-col gap-2" htmlFor="chamberId">
          <span className={LABEL}>
            {t("wizard.chamber.pick")}
            <span aria-hidden="true" className="text-[var(--danger)]"> *</span>
          </span>
          <select
            id="chamberId"
            required
            value={pending ?? value}
            onChange={(e) => (needsConfirm ? setPending(e.target.value) : onChoose(e.target.value))}
            className={INPUT}
          >
            <option value="">{t("wizard.choose")}</option>
            {chambers.map((c) => (
              <option key={c.id} value={c.id}>
                {chamberDisplayName(c.name, t)} ({c.code})
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-2" htmlFor="device">
          <span className={LABEL}>{t("wizard.chamber.device")}</span>
          <input id="device" readOnly value={device || "—"} className={INPUT} />
        </label>
      </div>
      {pending !== null && (
        <div
          role="alertdialog"
          onKeyDown={(e) => {
            if (e.key === "Escape") setPending(null);
          }}
          aria-labelledby="chamber-confirm" className="flex flex-col gap-2 rounded-lg border border-[var(--wbd)] bg-[var(--wbg)] p-3">
          <p id="chamber-confirm" className={WARNING}>{t("wizard.chamber.confirm")}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={BUTTON_ACTION}
              onClick={() => {
                onChoose(pending);
                setPending(null);
              }}
            >
              {t("wizard.chamber.change")}
            </button>
            <button type="button" autoFocus className={BUTTON} onClick={() => setPending(null)}>
              {t("wizard.chamber.keep")}
            </button>
          </div>
        </div>
      )}
      <p className={HINT}>{t("wizard.chamber.hint")}</p>
    </section>
  );
}
