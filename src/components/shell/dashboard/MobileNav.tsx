"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { chamberDisplayName } from "../../../client/i18n/chamber-name";
import { useI18n } from "../../../client/i18n/I18nProvider";
import { translate, type Locale } from "../../../client/i18n/translate";
import type { RoomsState } from "./ChamberMenu";
import { Icon } from "./icons";
import { iconButton } from "./styles";
import { useTheme, type Theme } from "./useTheme";

export interface MobileNavProps {
  rooms: RoomsState;
  /** Kode/ID chamber yang sedang dibuka, null bila bukan halaman chamber. */
  currentChamberParam: string | null;
  isManageRoomsPage: boolean;
  isBatchPage: boolean;
  isAdmin: boolean;
  onRetry: () => void;
}

const LOCALES: Locale[] = ["id", "en"];
const THEMES: Theme[] = ["light", "dark"];

/** Judul kelompok di laci. */
const GROUP_TITLE = "m-0 px-3 pb-2 text-xs font-semibold uppercase leading-4 tracking-[0.06em] text-[var(--mu)]";
/** Baris tautan/aksi di laci: tinggi minimum 48 px (target sentuh). */
const ROW =
  "flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-lg px-3 text-left text-base font-semibold text-[var(--tx)] no-underline hover:bg-[var(--hov)] aria-[current=page]:bg-[var(--navon)] aria-[current=page]:text-[var(--navontx)]";
/** Pilihan dua opsi (bahasa, tema): tombol 48 px, terpilih = aria-pressed. */
const CHOICE =
  "inline-flex min-h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg py-1 text-center leading-5 border border-[var(--bd)] bg-[var(--nav)] px-3 text-sm font-semibold text-[var(--tx)] hover:bg-[var(--hov)] aria-pressed:border-[var(--navontx)] aria-pressed:bg-[var(--navon)] aria-pressed:text-[var(--navontx)]";

/**
 * Menu hamburger untuk layar < 768 px: laci dari kanan berisi Ruang Deteksi,
 * Batch, bahasa, dan tema. Memakai `<dialog>` modal bawaan, jadi fokus terkunci
 * di dalamnya, Esc menutup, dan fokus kembali ke tombol pemicu.
 */
export default function MobileNav({
  rooms,
  currentChamberParam,
  isManageRoomsPage,
  isBatchPage,
  isAdmin,
  onRetry,
}: MobileNavProps) {
  const { t, locale, setLocale } = useI18n();
  const { theme, setTheme } = useTheme();
  const dialogRef = useRef<HTMLDialogElement>(null);

  const open = () => dialogRef.current?.showModal();
  const close = () => dialogRef.current?.close();

  // Laci tidak berguna di layar lebar: tutup bila jendela melebar melewati 768 px.
  useEffect(() => {
    const query = window.matchMedia("(min-width: 768px)");
    const onChange = () => query.matches && dialogRef.current?.close();
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={open}
        aria-haspopup="dialog"
        aria-label={t("nav.openMenu")}
        title={t("nav.openMenu")}
        className={`${iconButton} md:hidden`}
      >
        <Icon name="menu" />
      </button>

      <dialog
        ref={dialogRef}
        aria-label={t("nav.menu")}
        // Klik di latar (di luar panel) menutup laci.
        onClick={(e) => e.target === e.currentTarget && close()}
        className="m-0 ml-auto box-border h-dvh max-h-none w-[min(360px,calc(100vw-48px))] max-w-none overflow-hidden border-0 border-l border-[var(--bd)] bg-[var(--nav)] p-0 text-[var(--tx)] shadow-[0_12px_28px_var(--shadow)] backdrop:bg-black/40 motion-safe:open:animate-[v2-drawer_200ms_ease-out]"
      >
        <div className="flex h-full flex-col">
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-[var(--bd)] pl-4 pr-2">
            <h2 className="m-0 text-lg font-bold leading-7">{t("nav.menu")}</h2>
            <button
              type="button"
              onClick={close}
              aria-label={t("common.close")}
              title={t("common.close")}
              className="inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-lg text-[var(--mu)] hover:bg-[var(--hov)] hover:text-[var(--tx)]"
            >
              <Icon name="close" />
            </button>
          </div>

          <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-2 py-4">
            <nav aria-label={t("nav.mainMenu")} className="flex flex-col gap-6">
              <section>
                <h3 className={GROUP_TITLE}>{t("nav.rooms")}</h3>
                {rooms.status === "loading" && (
                  <p role="status" className="m-0 px-3 py-2 text-sm text-[var(--mu)]">
                    {t("nav.roomsLoading")}
                  </p>
                )}
                {rooms.status === "error" && (
                  <div role="alert" className="flex flex-col gap-2 px-3 py-2 text-sm text-[var(--mu)]">
                    <span>{t("nav.roomsError")}</span>
                    <button type="button" onClick={onRetry} className={`${ROW} -mx-3 text-[var(--navontx)]`}>
                      {t("nav.retry")}
                    </button>
                  </div>
                )}
                {rooms.status === "ready" && rooms.rooms.length === 0 && (
                  <p className="m-0 px-3 py-2 text-sm text-[var(--mu)]">{t("nav.roomsEmpty")}</p>
                )}
                {rooms.status === "ready" && rooms.rooms.length > 0 && (
                  <ul className="m-0 flex list-none flex-col gap-1 p-0">
                    {rooms.rooms.map((room) => {
                      const current = currentChamberParam === room.code || currentChamberParam === room.id;
                      return (
                        <li key={room.id}>
                          <Link
                            href={`/chamber/${encodeURIComponent(room.code)}`}
                            aria-current={current ? "page" : undefined}
                            onClick={close}
                            className={`${ROW} min-h-14 py-2`}
                          >
                            <Icon name="room" size={20} className="shrink-0" />
                            <span className="flex min-w-0 flex-1 flex-col">
                              <span className="truncate">{chamberDisplayName(room.name, t)}</span>
                              <small className="truncate text-xs font-medium leading-4 text-[var(--mu)]">
                                {room.deviceNames.length > 0 ? room.deviceNames.join(", ") : t("page.noDevice")}
                              </small>
                            </span>
                            {current && <Icon name="check" size={20} className="shrink-0" />}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <Link
                  href="/chambers"
                  aria-current={isManageRoomsPage ? "page" : undefined}
                  onClick={close}
                  className={`${ROW} mt-1`}
                >
                  <Icon name="grid" size={20} className="shrink-0" />
                  {t("nav.manageRooms")}
                </Link>
                {isAdmin && (
                  <Link
                    href="/chambers/new"
                    onClick={close}
                    className={`${ROW} mt-1 text-[var(--navontx)]`}
                  >
                    <Icon name="plus" size={20} className="shrink-0" />
                    {t("nav.addRoom")}
                  </Link>
                )}
              </section>

              <Link
                href="/batches"
                aria-current={isBatchPage ? "page" : undefined}
                onClick={close}
                className={ROW}
              >
                <Icon name="clipboard" size={20} className="shrink-0" />
                {t("nav.batch")}
              </Link>
            </nav>

            <section className="border-t border-[var(--bd)] pt-6">
              <h3 id="mobile-nav-language" className={GROUP_TITLE}>
                {t("nav.language")}
              </h3>
              <div role="group" aria-labelledby="mobile-nav-language" className="flex gap-2 px-1">
                {LOCALES.map((l) => (
                  <button
                    key={l}
                    type="button"
                    lang={l}
                    aria-pressed={l === locale}
                    onClick={() => setLocale(l)}
                    className={CHOICE}
                  >
                    <span className={`v2-flag v2-flag-${l} h-4 w-6`} aria-hidden="true" />
                    {translate(l, "nav.languageName")}
                  </button>
                ))}
              </div>
            </section>

            <section>
              <h3 id="mobile-nav-theme" className={GROUP_TITLE}>
                {t("nav.theme")}
              </h3>
              <div role="group" aria-labelledby="mobile-nav-theme" className="flex gap-2 px-1">
                {THEMES.map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={option === theme}
                    onClick={() => setTheme(option)}
                    className={CHOICE}
                  >
                    <Icon name={option === "dark" ? "moon" : "sun"} size={16} />
                    {t(option === "dark" ? "nav.themeDarkName" : "nav.themeLightName")}
                  </button>
                ))}
              </div>
            </section>
          </div>
        </div>
      </dialog>
    </>
  );
}
