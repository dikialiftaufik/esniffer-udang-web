"use client";

import { useState } from "react";
import { errorText } from "../../../../client/i18n/error-text.ts";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import ConfirmModal from "../../../../components/ui/ConfirmModal";
import { Icon } from "../../../../components/shell/dashboard/icons";
import { BUTTON, BUTTON_DANGER, BUTTON_PRIMARY, CONTROL_ICON } from "../../../../components/ui/controls";
import { draftAgeText, draftTitle, draftTitles, type DraftRecord } from "../../client/batch-draft.ts";
import type { useBatchDraft } from "../../hooks/useBatchDraft.ts";
import { BOX, HINT, LABEL, WARNING } from "./styles.ts";

type Draft = ReturnType<typeof useBatchDraft>;

/** Status simpan otomatis; menyatu dengan subjudul halaman supaya satu baris. */
export function DraftStatus({ draft }: { draft: Draft }) {
  const { t, locale } = useI18n();
  const { activeDraft, draftState } = draft;
  return (
    <span role="status">
      {draftState === "saving"
        ? t("wizard.draft.saving")
        : draftState === "saved" && activeDraft
          ? t("wizard.draft.saved", { age: errorText(locale, draftAgeText(activeDraft.updatedAt)) })
          : t("wizard.draft.auto")}
    </span>
  );
}

/** Konflik dan daftar draf di server (mode buat saja). */
export default function DraftPanel({ draft }: { draft: Draft }) {
  const { t, locale } = useI18n();
  const { drafts, activeDraft, draftState, draftNote } = draft;
  // Draf yang menunggu konfirmasi hapus; `record` null = isian yang sedang dibuka.
  const [pending, setPending] = useState<{ record: typeof activeDraft } | null>(null);
  // Tanpa isi, jangan sisakan wadah kosong yang menambah jarak.
  // Dialog tetap terpasang setelah draf terakhir hilang, supaya hasilnya terlihat.
  if (!draftNote && !drafts?.length && !pending) return null;
  const titles = drafts?.length ? draftTitles(drafts, locale) : null;
  const titleOf = (record: DraftRecord) => {
    const { place, when, repeat } = titles?.get(record.id) ?? { ...draftTitle(record, locale), repeat: 1 };
    const base = place ? `${place} · ${when}` : t("wizard.draft.titleDated", { when });
    return repeat > 1 ? `${base} (${repeat})` : base;
  };
  const confirmMessage = (record: typeof activeDraft) => {
    if (!record) return t("wizard.draft.confirmMessage", { name: t("wizard.draft.unsaved") });
    // Judul bertanggal sudah memuat kata "Draf", jadi tidak diulang di kalimatnya.
    const key = draftTitle(record, locale).place ? "wizard.draft.confirmMessage" : "wizard.draft.confirmMessageDated";
    return t(key, { name: titleOf(record) });
  };
  return (
    <div className="flex flex-col gap-3">
      {draftNote && (
        <div role="alert" className={BOX}>
          <p className={WARNING}>{errorText(locale, draftNote)}</p>
          <div className="flex flex-wrap gap-2">
            {draftState === "conflict" && (
              <button type="button" className={BUTTON} onClick={() => void draft.reloadDraft()}>
                <Icon name="refresh" size={CONTROL_ICON} />
                {t("wizard.draft.reload")}
              </button>
            )}
            {draftState === "error" && (
              <button
                type="button"
                className={BUTTON}
                onClick={draft.retry}
              >
                <Icon name="refresh" size={CONTROL_ICON} />
                {t("wizard.draft.retry")}
              </button>
            )}
            <button type="button" className={BUTTON_DANGER} onClick={() => setPending({ record: activeDraft })}>
              <Icon name="trash" size={CONTROL_ICON} />
              {t("wizard.draft.discardThis")}
            </button>
          </div>
        </div>
      )}
      {drafts && drafts.length > 0 && (
        <details className={BOX}>
          <summary className={`${LABEL} cursor-pointer`}>{t("wizard.draft.list", { count: drafts.length })}</summary>
          {/* Jarak dipasang di pembungkus: `gap` pada <details> tidak sampai ke isinya. */}
          <div className="mt-4 flex flex-col">
            <ul className="m-0 flex list-none flex-col divide-y divide-[var(--bd)] p-0">
              {drafts.slice(0, 5).map((row) => (
                <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-4 first:pt-0 last:pb-0">
                  <span className="flex min-w-0 flex-col">
                    <span className={`${LABEL} break-words`}>
                      {titleOf(row)}
                      {activeDraft?.id === row.id ? ` · ${t("wizard.draft.open")}` : ""}
                    </span>
                    <span className={HINT}>
                      {row.ownerOperator} · {row.ownerDevice ?? "—"} · {errorText(locale, draftAgeText(row.updatedAt))}
                    </span>
                  </span>
                  <span className="flex gap-2">
                    <button type="button" className={BUTTON_PRIMARY} disabled={Boolean(draft.resuming)} onClick={() => void draft.resumeDraft(row)}>
                      <Icon name="play" size={CONTROL_ICON} />
                      {t(draft.resuming === row.id ? "wizard.draft.resuming" : "wizard.draft.resume")}
                    </button>
                    <button type="button" className={BUTTON_DANGER} onClick={() => setPending({ record: row })}>
                      <Icon name="trash" size={CONTROL_ICON} />
                      {t("wizard.draft.discard")}
                    </button>
                  </span>
                </li>
              ))}
            </ul>
            {activeDraft && (
              <div className="mt-4 border-t border-[var(--bd)] pt-4">
                <button type="button" className={`${BUTTON} w-full sm:w-auto`} onClick={draft.startFresh}>
                  <Icon name="plus" size={CONTROL_ICON} />
                  {t("wizard.draft.fresh")}
                </button>
              </div>
            )}
          </div>
        </details>
      )}
      {pending && (
        <ConfirmModal
          title={t("confirm.title")}
          message={confirmMessage(pending.record)}
          confirmLabel={t("wizard.draft.confirmYes")}
          cancelLabel={t("picker.cancel")}
          successMessage={t("wizard.draft.deleted")}
          error={t("wizard.draft.deleteFailed")}
          onCancel={() => setPending(null)}
          onConfirm={() => draft.discard(pending.record)}
        />
      )}
    </div>
  );
}
