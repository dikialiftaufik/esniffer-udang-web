"use client";

import { useState, type ReactNode } from "react";
import { chamberDisplayName } from "../../../../client/i18n/chamber-name.ts";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { BUTTON, BUTTON_ACTION } from "../../../../components/ui/controls";
import type { Chamber } from "../../hooks/useWizardTesting.ts";
import SelectField from "../../../../components/ui/SelectField";
import { BOX, GRID, HINT, INPUT, LABEL, PANEL, SUBTITLE, WARNING } from "./styles.ts";

export const STEP_NUMBER =
  "flex h-8 w-8 shrink-0 items-center justify-center rounded-2xl bg-[var(--navontx)] text-sm font-bold leading-5 text-[var(--nav)]";

export default function ChamberStep({
  chambers,
  value,
  device,
  needsConfirm,
  onChoose,
  side = false,
  action,
  hint,
}: {
  chambers: Chamber[];
  value: string;
  device: string | null;
  /** Ada kalibrasi yang akan hilang bila ruang diganti. */
  needsConfirm: boolean;
  onChoose: (chamberId: string) => void;
  /** Di kolom samping detail kelompok: kartu berlatar dan isian bertumpuk. */
  side?: boolean;
  /** Tombol di samping pilihan ruang (mis. "Simpan"). */
  action?: ReactNode;
  hint?: string;
}) {
  const { t } = useI18n();
  const [pending, setPending] = useState<string | null>(null);
  return (
    <section className={side ? PANEL : BOX} aria-labelledby="chamber-title">
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className={STEP_NUMBER}>1</span>
        <h3 id="chamber-title" className={SUBTITLE}>{t("wizard.chamber.title")}</h3>
      </div>
      <div className={side ? "grid gap-3" : GRID}>
        <div className="flex min-w-0 flex-col gap-2">
          <label id="chamberId-label" htmlFor="chamberId" className={LABEL}>
            {t("wizard.chamber.pick")}
            <span aria-hidden="true" className="text-[var(--danger)]"> *</span>
          </label>
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <SelectField
                id="chamberId"
                labelledBy="chamberId-label"
                value={pending ?? value}
                onChange={(next) => (needsConfirm ? setPending(next) : onChoose(next))}
                options={[
                  ["", t("wizard.choose")],
                  ...chambers.map((c) => [c.id, `${chamberDisplayName(c.name, t)} (${c.code})`] as const),
                ]}
              />
            </div>
            {action}
          </div>
        </div>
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
      <p className={HINT}>{hint ?? t("wizard.chamber.hint")}</p>
    </section>
  );
}
