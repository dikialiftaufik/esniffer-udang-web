"use client";

import { useI18n } from "../../../client/i18n/I18nProvider";
import { translate, type Locale } from "../../../client/i18n/translate";
import { Icon } from "./icons";
import { closeButton, optionCheck, optionItem, panel } from "./styles";
import { useMenu } from "./useMenu";

const LOCALES: Locale[] = ["id", "en"];

/** Pemilih bahasa dashboard (listbox). Nama bahasa selalu dalam bahasanya sendiri. */
export default function LanguageMenu() {
  const { locale, setLocale, t } = useI18n();
  const { isOpen, toggle, close, rootRef, triggerRef, panelRef, onPanelKeyDown } =
    useMenu();
  const nameOf = (l: Locale) => translate(l, "nav.languageName");

  return (
    <div className="relative" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`${t("nav.language")}: ${nameOf(locale)}`}
        className="box-border inline-flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--bd)] bg-[var(--nav)] px-3 text-sm font-semibold text-[var(--tx)] hover:bg-[var(--hov)]"
      >
        <span className={`v2-flag v2-flag-${locale} h-5 w-7`} aria-hidden="true" />
        <span className="hidden md:inline">{nameOf(locale)}</span>
        <Icon
          name="chevronDown"
          size={16}
          className={`transition-transform duration-150 ${isOpen ? "rotate-180" : ""}`}
        />
      </button>

      {isOpen && (
        <div className={`${panel} right-0 w-[320px] overflow-hidden`}>
          <div className="flex items-center justify-between gap-3 border-b border-[var(--bd)] pb-1.5 pl-4 pr-3 pt-2.5">
            <h3 className="m-0 text-[17px] font-bold">{t("nav.language")}</h3>
            <button
              type="button"
              onClick={() => close(true)}
              aria-label={t("common.close")}
              title={t("common.close")}
              className={closeButton}
            >
              <Icon name="close" />
            </button>
          </div>
          <div
            ref={panelRef}
            role="listbox"
            aria-label={t("nav.language")}
            onKeyDown={onPanelKeyDown}
            className="p-1.5"
          >
            {LOCALES.map((l) => (
              <button
                key={l}
                type="button"
                role="option"
                aria-selected={l === locale}
                lang={l}
                onClick={() => {
                  setLocale(l);
                  close(true);
                }}
                className={`${optionItem} min-h-[52px]`}
              >
                <span className={`v2-flag v2-flag-${l} h-6 w-[34px]`} aria-hidden="true" />
                <b className="flex-1 text-[15px] font-semibold">{nameOf(l)}</b>
                <span className={optionCheck}>
                  <Icon name="check" size={18} />
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
