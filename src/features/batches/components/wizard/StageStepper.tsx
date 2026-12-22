"use client";

import { useI18n } from "../../../../client/i18n/I18nProvider";
import { Icon } from "../../../../components/shell/dashboard/icons";
import type { StageStatus } from "../../model/wizard-view.ts";

export const STAGE_KEYS = [
  "wizard.stage.departure",
  "wizard.stage.purchase",
  "wizard.stage.arrival",
  "wizard.stage.roomTest",
  "wizard.stage.coldTest",
] as const;

const DOT: Record<StageStatus, string> = {
  empty: "border-[var(--bd)] bg-[var(--st)] text-[var(--mu)]",
  active: "border-[var(--infobd)] bg-[var(--infobg)] text-[var(--infotx)]",
  filled: "border-[var(--onbd)] bg-[var(--onbg)] text-[var(--ontx)]",
  error: "border-[var(--danger)] bg-[var(--dangerbg)] text-[var(--danger)]",
};
const TEXT: Record<StageStatus, string> = {
  empty: "text-[var(--mu)]",
  active: "text-[var(--infotx)]",
  filled: "text-[var(--ontx)]",
  error: "text-[var(--danger)]",
};

export default function StageStepper({
  statuses,
  current,
  locked,
  onSelect,
}: {
  statuses: readonly StageStatus[];
  current: number;
  locked: (stage: number) => boolean;
  onSelect: (stage: number) => void;
}) {
  const { t } = useI18n();
  return (
    <nav aria-label={t("wizard.stages")}>
      <ol className="m-0 grid list-none grid-cols-2 gap-2 p-0 md:grid-cols-3 md:gap-4 xl:grid-cols-5">
        {STAGE_KEYS.map((key, i) => (
          <li key={key} className="flex">
            <button
              type="button"
              aria-current={current === i ? "step" : undefined}
              disabled={locked(i)}
              onClick={() => onSelect(i)}
              className="flex w-full cursor-pointer items-center gap-2 rounded-xl border border-[var(--bd)] bg-[var(--nav)] p-3 text-left hover:bg-[var(--hov)] disabled:cursor-not-allowed disabled:opacity-50 aria-[current=step]:border-[var(--navontx)] aria-[current=step]:bg-[var(--navon)]"
            >
              <span aria-hidden="true" className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-2xl border text-sm font-bold leading-5 ${DOT[statuses[i]]}`}>
                {i + 1}
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="text-sm font-semibold leading-5 text-[var(--tx)]">{t(key)}</span>
                <span className={`text-xs font-semibold leading-4 ${TEXT[statuses[i]]}`}>{t(`wizard.status.${statuses[i]}`)}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
