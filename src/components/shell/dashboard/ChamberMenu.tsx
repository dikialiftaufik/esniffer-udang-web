"use client";

import Link from "next/link";
import { chamberDisplayName } from "../../../client/i18n/chamber-name";
import { useI18n } from "../../../client/i18n/I18nProvider";
import { Icon } from "./icons";
import { divider, menuItem, menuItemBase, optionCheck, optionItem, panel } from "./styles";
import { useMenu } from "./useMenu";

export interface RoomItem {
  id: string;
  code: string;
  name: string;
  /** Perangkat yang sedang terpasang (dari `GET /api/v1/chambers`). */
  deviceNames: string[];
}

export type RoomsState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; rooms: RoomItem[] };

export interface ChamberMenuProps {
  rooms: RoomsState;
  /** Kode/ID chamber yang sedang dibuka, null bila bukan halaman chamber. */
  currentChamberParam: string | null;
  /** True bila sedang di `/chamber/*` atau `/chambers*`. */
  isRoomsSection: boolean;
  isAdmin: boolean;
  onRetry: () => void;
}

/** "Ruang Deteksi": daftar chamber aktif, kelola daftar, dan tambah (ADMIN). */
export default function ChamberMenu({
  rooms,
  currentChamberParam,
  isRoomsSection,
  isAdmin,
  onRetry,
}: ChamberMenuProps) {
  const { t } = useI18n();
  const { isOpen, toggle, close, rootRef, triggerRef, panelRef, onPanelKeyDown } =
    useMenu();
  const isCurrent = (room: RoomItem) =>
    currentChamberParam === room.code || currentChamberParam === room.id;

  return (
    <div className="relative" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-current={isRoomsSection ? "page" : undefined}
        className="box-border inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border-b-2 border-transparent px-4 text-sm font-semibold text-[var(--lab)] hover:bg-[var(--hov)] aria-[current=page]:border-[var(--navontx)] aria-[current=page]:bg-[var(--navon)] aria-[current=page]:text-[var(--navontx)]"
      >
        <span>{t("nav.rooms")}</span>
        <Icon
          name="chevronDown"
          size={16}
          className={`transition-transform duration-150 ${isOpen ? "rotate-180" : ""}`}
        />
      </button>

      {isOpen && (
        <div
          ref={panelRef}
          role="menu"
          aria-label={t("nav.rooms")}
          onKeyDown={onPanelKeyDown}
          className={`${panel} left-0 w-[300px] p-1.5`}
        >
          {rooms.status === "loading" && (
            <p role="status" className="px-2.5 py-3 text-sm text-[var(--mu)]">
              {t("nav.roomsLoading")}
            </p>
          )}
          {rooms.status === "error" && (
            <div role="alert" className="flex flex-col gap-1 px-2.5 py-2 text-sm text-[var(--mu)]">
              <span>{t("nav.roomsError")}</span>
              <button
                type="button"
                role="menuitem"
                onClick={onRetry}
                className={`${menuItemBase} font-semibold text-[var(--navontx)] hover:bg-[var(--hov)]`}
              >
                {t("nav.retry")}
              </button>
            </div>
          )}
          {rooms.status === "ready" && rooms.rooms.length === 0 && (
            <p className="px-2.5 py-3 text-sm text-[var(--mu)]">{t("nav.roomsEmpty")}</p>
          )}
          {rooms.status === "ready" &&
            rooms.rooms.map((room) => (
              <Link
                key={room.id}
                href={`/chamber/${encodeURIComponent(room.code)}`}
                role="menuitemradio"
                aria-checked={isCurrent(room)}
                onClick={() => close(false)}
                className={`${optionItem} min-h-16`}
              >
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--st)] text-[var(--mu)] group-aria-checked:bg-[var(--bg)] group-aria-checked:text-[var(--navontx)]">
                  <Icon name="room" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <b className="truncate text-[15px] font-semibold group-aria-checked:font-bold">
                    {chamberDisplayName(room.name, t)}
                  </b>
                  <small className="truncate text-xs text-[var(--mu)] group-aria-checked:text-[var(--navontx)]">
                    {room.deviceNames.length > 0
                      ? room.deviceNames.join(", ")
                      : t("page.noDevice")}
                  </small>
                </span>
                <span className={optionCheck}>
                  <Icon name="check" size={18} />
                </span>
              </Link>
            ))}

          <div role="separator" className={divider} />
          <Link
            href="/chambers"
            role="menuitem"
            onClick={() => close(false)}
            className={menuItem}
          >
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--st)] text-[var(--mu)]">
              <Icon name="grid" size={18} />
            </span>
            <span>{t("nav.manageRooms")}</span>
          </Link>

          {isAdmin && (
            <Link
              href="/chambers/new"
              role="menuitem"
              onClick={() => close(false)}
              className={menuItem}
            >
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--st)] text-[var(--mu)]">
                <Icon name="plus" size={18} />
              </span>
              <span>{t("nav.addRoom")}</span>
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
