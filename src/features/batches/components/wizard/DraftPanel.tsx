"use client";

import { errorText } from "../../../../client/i18n/error-text.ts";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { BUTTON } from "../../../../components/ui/controls";
import { draftAgeText } from "../../client/batch-draft.ts";
import type { useBatchDraft } from "../../hooks/useBatchDraft.ts";
import { BOX, HINT, LABEL, WARNING } from "./styles.ts";

/** Status simpan otomatis, konflik, dan daftar draf di server (mode buat saja). */
export default function DraftPanel({ draft }: { draft: ReturnType<typeof useBatchDraft> }) {
  const { t, locale } = useI18n();
  const { drafts, activeDraft, draftState, draftNote } = draft;
  return (
    <div className="flex flex-col gap-3">
      <p role="status" className={HINT}>
        {draftState === "saving"
          ? t("wizard.draft.saving")
          : draftState === "saved" && activeDraft
            ? t("wizard.draft.saved", { age: errorText(locale, draftAgeText(activeDraft.updatedAt)) })
            : t("wizard.draft.auto")}
      </p>
      {draftNote && (
        <div role="alert" className={BOX}>
          <p className={WARNING}>{errorText(locale, draftNote)}</p>
          <div className="flex flex-wrap gap-2">
            {draftState === "conflict" && (
              <button type="button" className={BUTTON} onClick={() => void draft.reloadDraft()}>
                {t("wizard.draft.reload")}
              </button>
            )}
            {draftState === "error" && (
              <button
                type="button"
                className={BUTTON}
                onClick={draft.retry}
              >
                {t("wizard.draft.retry")}
              </button>
            )}
            <button type="button" className={BUTTON} onClick={() => void draft.discard(activeDraft)}>
              {t("wizard.draft.discardThis")}
            </button>
          </div>
        </div>
      )}
      {drafts && drafts.length > 0 && (
        <details className={BOX}>
          <summary className={`${LABEL} cursor-pointer`}>{t("wizard.draft.list", { count: drafts.length })}</summary>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {drafts.slice(0, 5).map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex min-w-0 flex-col">
                  <span className={`${LABEL} truncate`}>
                    {row.label}
                    {activeDraft?.id === row.id ? ` · ${t("wizard.draft.open")}` : ""}
                  </span>
                  <span className={HINT}>
                    {row.ownerOperator} · {row.ownerDevice ?? "—"} · {errorText(locale, draftAgeText(row.updatedAt))}
                  </span>
                </span>
                <span className="flex gap-2">
                  <button type="button" className={BUTTON} onClick={() => draft.resumeDraft(row)}>
                    {t("wizard.draft.resume")}
                  </button>
                  <button type="button" className={`${BUTTON} text-[var(--danger)]`} onClick={() => void draft.discard(row)}>
                    {t("wizard.draft.discard")}
                  </button>
                </span>
              </li>
            ))}
          </ul>
          <p className={HINT}>{t("wizard.draft.photoNote")}</p>
          {activeDraft && (
            <button type="button" className={BUTTON} onClick={draft.startFresh}>
              {t("wizard.draft.fresh")}
            </button>
          )}
        </details>
      )}
    </div>
  );
}
