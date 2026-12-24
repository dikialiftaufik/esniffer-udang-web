"use client";

import type { ReactNode } from "react";
import InfoPopover from "../../../../components/ui/InfoPopover";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { Icon } from "../../../../components/shell/dashboard/icons";
import { BUTTON, BUTTON_ACTION, CONTROL_ICON } from "../../../../components/ui/controls";
import type { CalibrationCard } from "../../model/wizard-view.ts";
import { STEP_NUMBER } from "./ChamberStep";
import { BOX, HINT, INPUT, LABEL, PANEL, SUBTITLE } from "./styles.ts";

export interface CalibrationCardProps {
  state: CalibrationCard;
  minutes: string;
  remaining: string;
  /** Yang harus dilakukan operator selama langkah ini. */
  instruction?: string;
  onMinutes: (value: string) => void;
  onStart: () => void;
  onRestart: () => void;
}

const PILL: Record<CalibrationCard, string> = {
  locked: "border-[var(--bd)] bg-[var(--st)] text-[var(--mu)]",
  ready: "border-[var(--infobd)] bg-[var(--infobg)] text-[var(--infotx)]",
  running: "border-[var(--wbd)] bg-[var(--wbg)] text-[var(--wtx)]",
  done: "border-[var(--onbd)] bg-[var(--onbg)] text-[var(--ontx)]",
};

export default function CalibrationStep({
  cards,
  busy,
  side = false,
  footer,
}: {
  cards: CalibrationCardProps[];
  busy: boolean;
  /** Di kolom samping detail kelompok: kartu berlatar, satu kolom mulai `xl`. */
  side?: boolean;
  footer?: ReactNode;
}) {
  const { t } = useI18n();
  const done = cards.filter((c) => c.state === "done").length;
  return (
    <section className={side ? PANEL : BOX} aria-labelledby="calibration-title">
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className={STEP_NUMBER}>2</span>
        <h3 id="calibration-title" className={SUBTITLE}>{t("wizard.calibration.title")}</h3>
      </div>
      <p role="status" className={HINT}>{t("wizard.calibration.count", { done })}</p>
      <div className={`grid gap-4 md:grid-cols-2 ${side ? "xl:grid-cols-1" : ""}`}>
        {cards.map((card, i) => {
          const locked = card.state === "locked";
          return (
            <div key={i} className={`${BOX} bg-[var(--st)]`}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 flex-col items-start gap-2">
                  <span className={LABEL}>{t(i === 0 ? "wizard.calibration.closed" : "wizard.calibration.open")}</span>
                  <span className={`inline-flex items-center gap-1 rounded-lg border px-2 text-sm font-semibold leading-6 ${PILL[card.state]}`}>
                    {card.state === "done" && <Icon name="check" size={CONTROL_ICON} />}
                    {t(`wizard.calibration.${card.state}`)}
                    {card.state === "running" && ` ${card.remaining}`}
                  </span>
                </div>
                {/* Tombol 32 px sejajar dengan baris judul 20 px. */}
                {card.instruction && (
                  <span className="-my-1 inline-flex shrink-0">
                    <InfoPopover label={t("wizard.calibration.info", { n: i + 1 })} text={card.instruction} />
                  </span>
                )}
              </div>
              <label className={`flex items-center gap-2 ${HINT}`}>
                {t("wizard.calibration.duration")}
                <input
                  type="number"
                  inputMode="numeric"
                  value={card.minutes}
                  disabled={locked || card.state === "running" || card.state === "done"}
                  onChange={(e) => card.onMinutes(e.target.value)}
                  className={`${INPUT} max-w-24`}
                />
                {t("wizard.calibration.minutes")}
              </label>
              <button
                id={`calibration-${i + 1}`}
                type="button"
                onClick={card.onStart}
                disabled={busy || card.state !== "ready"}
                className={`${card.state === "ready" ? BUTTON_ACTION : BUTTON} w-full`}
              >
                {card.state === "done" && <Icon name="check" size={CONTROL_ICON} />}
                {card.state === "done" ? t("wizard.calibration.finished") : t("wizard.calibration.start", { n: i + 1 })}
              </button>
              {locked && i > 0 && <p className={HINT}>{t("wizard.calibration.wait")}</p>}
              {card.state === "running" && (
                <button type="button" onClick={card.onRestart} disabled={busy} className="cursor-pointer self-start text-sm font-semibold leading-5 text-[var(--tx)] underline">
                  {t("wizard.calibration.restart")}
                </button>
              )}
            </div>
          );
        })}
      </div>
      {footer}
    </section>
  );
}
