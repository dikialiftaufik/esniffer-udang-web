"use client";

import Link from "next/link";
import { useState } from "react";
import { useI18n } from "../../../client/i18n/I18nProvider";
import {
  LogoutError,
  useAuth,
  type AuthUser,
} from "../../../features/auth/client/AuthProvider";
import { Icon } from "./icons";
import { avatar, divider, iconButton, menuItem, menuItemBase, panel, panelSheet } from "./styles";
import { useMenu } from "./useMenu";

export interface AccountMenuProps {
  user: AuthUser;
  onAddRoom: () => void;
}

/**
 * Menu akun v2: inisial, email, peran, operator, dan aksi `UserMenu`
 * (tambah chamber untuk ADMIN, pencatatan, keluar beserta galatnya).
 */
export default function AccountMenu({ user, onAddRoom }: AccountMenuProps) {
  const { t } = useI18n();
  const { logout, operatorName } = useAuth();
  const { isOpen, toggle, close, rootRef, triggerRef, panelRef, onPanelKeyDown } =
    useMenu();
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const isAdmin = user.role === "ADMIN";
  const initial = user.email.charAt(0).toUpperCase();

  const handleLogout = async () => {
    setLogoutError(null);
    setIsLoggingOut(true);
    try {
      // logout() melempar LogoutError saat gagal, dan mengalihkan saat berhasil/401.
      await logout();
    } catch (err) {
      // Pesan LogoutError berasal dari server (tetap berbahasa Indonesia, P13).
      setLogoutError(
        err instanceof LogoutError ? err.message : t("account.signOutFailed"),
      );
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <div className="relative" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={t("account.menu")}
        className={iconButton}
      >
        <span className={`${avatar} h-7 w-7 text-sm`} aria-hidden="true">
          {initial}
        </span>
      </button>

      {logoutError && (
        <p
          role="alert"
          className="absolute right-0 top-full z-30 mt-1 w-max max-w-[260px] rounded-lg bg-[var(--dangerbg)] px-2 py-1 text-xs font-medium text-[var(--danger)]"
        >
          {logoutError}
        </p>
      )}

      {isOpen && (
        <div
          ref={panelRef}
          role="menu"
          aria-label={t("account.menu")}
          onKeyDown={onPanelKeyDown}
          className={`${panel} ${panelSheet} right-0 w-72 p-1.5`}
        >
          <div className="flex items-center gap-3 p-2.5">
            <span className={`${avatar} h-11 w-11 text-lg`} aria-hidden="true">
              {initial}
            </span>
            <div className="flex min-w-0 flex-col items-start">
              <p className="m-0 max-w-full truncate text-[15px] font-semibold">{user.email}</p>
              <span className="mt-1 inline-flex min-h-[22px] items-center gap-1 rounded-full bg-[var(--navon)] px-2 text-xs font-semibold text-[var(--navontx)]">
                <Icon name="shield" size={14} />
                <span>{t(isAdmin ? "account.roleAdmin" : "account.roleViewer")}</span>
              </span>
              {operatorName && (
                <span className="mt-1 max-w-full truncate text-xs text-[var(--mu)]">
                  {t("account.operator", { name: operatorName })}
                </span>
              )}
            </div>
          </div>
          <div role="separator" className={divider} />
          {isAdmin && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                close(false);
                onAddRoom();
              }}
              className={menuItem}
            >
              <Icon name="plus" />
              <span>{t("account.addRoom")}</span>
            </button>
          )}
          <Link
            href="/batches"
            role="menuitem"
            onClick={() => close(false)}
            className={menuItem}
          >
            <Icon name="clipboard" />
            <span>{t("account.records")}</span>
          </Link>
          <div role="separator" className={divider} />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              close(false);
              void handleLogout();
            }}
            disabled={isLoggingOut}
            className={`${menuItemBase} text-[var(--danger)] hover:bg-[var(--dangerbg)]`}
          >
            <Icon name="signOut" />
            <span>{isLoggingOut ? t("account.signingOut") : t("account.signOut")}</span>
          </button>
        </div>
      )}
    </div>
  );
}
