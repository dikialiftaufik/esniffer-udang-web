"use client";

import { useId, useState } from "react";
import { errorText } from "../../../client/i18n/error-text.ts";
import { useI18n } from "../../../client/i18n/I18nProvider";
import { Icon } from "../../../components/shell/dashboard/icons";
import { BUTTON, BUTTON_DANGER, CONTROL_ICON } from "../../../components/ui/controls";
import ModalShell, { DIALOG_ACTIONS } from "../../../components/ui/ModalShell";
import type { GroupItem } from "../model/view-types.ts";

export type EndScope = "room" | "cold" | "all";

const TEXT = {
  room: { label: "detail.end.room", hint: "detail.end.roomHint", ok: "detail.end.roomOk" },
  cold: { label: "detail.end.cold", hint: "detail.end.coldHint", ok: "detail.end.coldOk" },
  all: { label: "detail.end.both", hint: "detail.end.bothHint", ok: "detail.end.bothOk" },
} as const;

interface EndTestingDialogProps {
  groups: Pick<GroupItem, "storageCondition" | "endedAtUtc">[];
  busy: boolean;
  error: string | null;
  onConfirm: (scope: EndScope) => void;
  onCancel: () => void;
}

/**
 * Pilihan pengujian yang diakhiri. Dirender hanya saat dibuka, jadi pilihan
 * selalu mulai kosong.
 */
export default function EndTestingDialog({ groups, busy, error, onConfirm, onCancel }: EndTestingDialogProps) {
  const { t, locale } = useI18n();
  const [scope, setScope] = useState<EndScope | null>(null);
  const [missing, setMissing] = useState(false);
  const titleId = useId();
  const messageId = useId();

  const running = (cold: boolean) =>
    groups.some((g) => (g.storageCondition === "cold") === cold && !g.endedAtUtc);
  const options: { value: EndScope; enabled: boolean }[] = [
    { value: "room", enabled: running(false) },
    { value: "cold", enabled: running(true) },
    { value: "all", enabled: running(false) || running(true) },
  ];

  return (
    <ModalShell labelledBy={titleId} describedBy={messageId} onClose={() => !busy && onCancel()}>
      <div className="flex w-full flex-col gap-2">
        <h2 id={titleId} className="m-0 text-base font-bold leading-6 md:text-lg md:leading-7">{t("detail.end.question")}</h2>
        <p id={messageId} className="m-0 text-sm leading-5 text-[var(--mu)]">{t("detail.end.desc")}</p>
      </div>
      <fieldset className="m-0 flex w-full min-w-0 flex-col gap-2 border-0 p-0 text-left">
        <legend className="mb-2 p-0 text-sm font-semibold leading-5">{t("detail.end.legend")}</legend>
        {options.map((o) => (
          <label
            key={o.value}
            className={`flex items-start gap-2 rounded-lg border border-[var(--bd)] p-2 ${o.enabled ? "cursor-pointer" : "opacity-50"}`}
          >
            <input
              type="radio"
              className="ui-radio"
              name="end-testing-scope"
              value={o.value}
              checked={scope === o.value}
              disabled={!o.enabled || busy}
              onChange={() => {
                setScope(o.value);
                setMissing(false);
              }}
            />
            <span className="flex min-w-0 flex-col">
              <span className="text-sm font-semibold leading-5">{t(TEXT[o.value].label)}</span>
              <span className="text-xs leading-4 text-[var(--mu)]">{t(TEXT[o.value].hint)}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <p className="m-0 text-xs leading-4 text-[var(--mu)]">{t("detail.end.keep")}</p>
      {(missing || error) && (
        <p role="alert" className="m-0 text-sm font-semibold leading-5 text-[var(--danger)]">
          {missing ? t("detail.end.pickFirst") : errorText(locale, error ?? "")}
        </p>
      )}
      <div className={DIALOG_ACTIONS}>
        <button type="button" autoFocus disabled={busy} onClick={onCancel} className={`${BUTTON} shrink-0`}>
          {t("detail.cancel")}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => (scope ? onConfirm(scope) : setMissing(true))}
          className={`${BUTTON_DANGER} flex-1`}
        >
          <Icon name="stopCircle" size={CONTROL_ICON} />
          {busy ? t("detail.processing") : t(scope ? TEXT[scope].ok : "detail.end.title")}
        </button>
      </div>
    </ModalShell>
  );
}
