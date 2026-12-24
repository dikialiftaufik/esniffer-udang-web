"use client";

import { useCallback, useId, type KeyboardEvent, type RefObject } from "react";
import { useI18n } from "../../client/i18n/I18nProvider";
import { Icon } from "../shell/dashboard/icons";
import { panel } from "../shell/dashboard/styles";
import { useMenu } from "../shell/dashboard/useMenu";
import { CONTROL_ICON } from "./controls";

const TRIGGER =
  "inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--mu)] hover:bg-[var(--hov)] hover:text-[var(--tx)] aria-expanded:bg-[var(--hov)] aria-expanded:text-[var(--tx)]";

/** Enter dan Spasi bekerja seperti pada tombol. */
const press = (run: () => void) => (event: KeyboardEvent) => {
  if (event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  run();
};

/**
 * Petunjuk kecil di dekat ikonnya; tutup lewat silang, Esc, atau ketuk di luar.
 * Pemicunya `span` ber-peran tombol, bukan `<button>`, agar petunjuk tetap bisa
 * dibaca saat berada di dalam `fieldset` yang dinonaktifkan.
 */
export default function InfoPopover({ label, text }: { label: string; text: string }) {
  const { t } = useI18n();
  const { isOpen, toggle, close: closeMenu, rootRef, triggerRef } = useMenu({ closeOnTab: false, focusFirst: false });
  const titleId = useId();
  const close = () => closeMenu(true);
  // `autoFocus` React tidak berlaku untuk `span`.
  const focusOnOpen = useCallback((node: HTMLSpanElement | null) => node?.focus(), []);
  return (
    <span ref={rootRef as RefObject<HTMLSpanElement | null>} className="relative inline-flex shrink-0">
      <span
        ref={triggerRef as unknown as RefObject<HTMLSpanElement | null>}
        role="button"
        tabIndex={0}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label={label}
        title={label}
        onClick={(event) => {
          event.preventDefault();
          toggle();
        }}
        onKeyDown={press(toggle)}
        className={TRIGGER}
      >
        <Icon name="info" size={CONTROL_ICON} />
      </span>
      {isOpen && (
        <span role="dialog" aria-labelledby={titleId} className={`${panel} !top-10 right-0 flex w-64 flex-col gap-2 p-3 text-left`}>
          <span className="flex items-center justify-between gap-2">
            <span id={titleId} className="text-sm font-semibold leading-5 text-[var(--tx)]">{label}</span>
            <span
              role="button"
              tabIndex={0}
              ref={focusOnOpen}
              aria-label={t("wizard.calibration.infoClose")}
              title={t("wizard.calibration.infoClose")}
              onClick={(event) => {
                event.preventDefault();
                close();
              }}
              onKeyDown={press(close)}
              className={TRIGGER}
            >
              <Icon name="close" size={CONTROL_ICON} />
            </span>
          </span>
          <span className="text-sm font-normal leading-5 text-[var(--mu)]">{text}</span>
        </span>
      )}
    </span>
  );
}
