"use client";

import { useI18n } from "../../../client/i18n/I18nProvider";
import { errorText } from "../../../client/i18n/error-text.ts";
import { useEffect, useRef, useState } from "react";
import type { GroupItem } from "../model/view-types.ts";

export type EndScope = "room" | "cold" | "all";

interface EndTestingDialogProps {
  groups: Pick<GroupItem, "storageCondition" | "endedAtUtc">[];
  busy: boolean;
  error: string | null;
  onConfirm: (scope: EndScope) => void;
  onCancel: () => void;
}

const btn =
  "flex-1 min-h-[44px] rounded-xl border text-sm font-mono font-bold transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50";

/**
 * Pilihan pengujian yang diakhiri. Dirender hanya saat dibuka, jadi pilihan
 * selalu mulai kosong. `<dialog>` + `showModal()` memberi fokus terkurung dan
 * Escape bawaan browser.
 */
export default function EndTestingDialog({ groups, busy, error, onConfirm, onCancel }: EndTestingDialogProps) {
  const { t, locale } = useI18n();
  const [scope, setScope] = useState<EndScope | null>(null);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);

  const running = (cold: boolean) =>
    groups.some((g) => (g.storageCondition === "cold") === cold && !g.endedAtUtc);
  const options: { value: EndScope; label: string; enabled: boolean }[] = [
    { value: "room", label: t("detail.end.room"), enabled: running(false) },
    { value: "cold", label: t("detail.end.cold"), enabled: running(true) },
    { value: "all", label: t("detail.end.both"), enabled: running(false) || running(true) },
  ];

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onCancel();
      }}
      aria-labelledby="end-testing-title"
      style={{ background: "linear-gradient(180deg, #24407f 0%, #16295c 100%)" }}
      className="m-auto w-[calc(100%-32px)] max-w-sm rounded-2xl border border-white/15 p-5 text-white backdrop:bg-black/60"
    >
      <div className="space-y-4">
        <h3 id="end-testing-title" className="text-base font-mono font-bold">
          {t("detail.end.title")}
        </h3>
        {error && (
          <p role="alert" className="p-3 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-200 text-xs font-mono">
            {errorText(locale, error)}
          </p>
        )}
        <fieldset className="space-y-2">
          <legend className="sr-only">{t("detail.end.legend")}</legend>
          {options.map((o) => (
            <label
              key={o.value}
              className={`flex min-h-[44px] items-center gap-3 rounded-xl border border-white/15 px-3 text-sm font-mono ${o.enabled ? "cursor-pointer" : "opacity-50"}`}
            >
              <input
                type="radio"
                className="ui-radio"
                name="end-testing-scope"
                value={o.value}
                checked={scope === o.value}
                disabled={!o.enabled || busy}
                onChange={() => setScope(o.value)}
              />
              {o.label}
            </label>
          ))}
        </fieldset>
        <p className="text-xs font-mono text-white/75 leading-relaxed">
          {t("detail.end.warning")}
        </p>
        <div className="flex gap-2">
          <button type="button" onClick={onCancel} disabled={busy} className={`${btn} border-white/15 text-white/80 hover:bg-white/10`}>
            {t("detail.cancel")}
          </button>
          <button
            type="button"
            onClick={() => scope && onConfirm(scope)}
            disabled={!scope || busy}
            className={`${btn} border-rose-400/50 bg-rose-500/25 text-rose-100 hover:bg-rose-500/35`}
          >
            {t(busy ? "detail.processing" : "detail.end.title")}
          </button>
        </div>
      </div>
    </dialog>
  );
}
