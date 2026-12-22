"use client";

import { useI18n } from "../../client/i18n/I18nProvider";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "../../features/auth/client/AuthProvider";
import CreateChamberModal from "../../features/chambers/components/CreateChamberModal";
import NotificationBell from "../../features/notifications/components/NotificationBell";
import Nav, { type ChamberNavItem } from "./Nav";
import UserMenu from "./UserMenu";

/**
 * Shell header aplikasi: brand, navigasi chamber, notifikasi, dan menu akun.
 *
 * Header tidak lagi memegang detail menu maupun navigasi; keduanya tinggal di
 * `Nav` dan `UserMenu` supaya berkas ini tetap tipis. `Footer` sengaja tidak
 * dirender di sini karena layout dashboard yang menempatkannya.
 */
export default function AppHeader() {
  const { t } = useI18n();
  const pathname = usePathname();
  const { user, apiFetch } = useAuth();
  const [chambers, setChambers] = useState<ChamberNavItem[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  const isLoginPage = pathname === "/login";
  const pathParts = pathname?.split("/") || [];
  const currentChamberParam = pathParts[1] === "chamber" ? pathParts[2] : null;

  // Fetch chambers when user is authenticated and not on login page
  useEffect(() => {
    if (!user || isLoginPage) return;

    let isMounted = true;
    const fetchChambers = async () => {
      try {
        const res = await apiFetch("/api/v1/chambers?active=true&limit=50");
        if (!res.ok) return;
        const json = await res.json();
        if (!isMounted || !Array.isArray(json.data)) return;
        // Filter out debug/test chambers (code starting with DBG/dbg)
        setChambers(
          json.data.filter((c: ChamberNavItem) => !/^dbg/i.test(c.code)),
        );
      } catch {
        // Silently handle - poller / route handles degraded state
      }
    };

    void fetchChambers();
    return () => {
      isMounted = false;
    };
  }, [user, isLoginPage, apiFetch, refreshKey]);

  return (
    <>
      <header className="relative z-10 flex flex-wrap justify-between items-center px-6 py-4 rounded-2xl bg-white/10 backdrop-blur-lg border border-white/20 shadow-[0_8px_32px_0_rgba(0,0,0,0.3)] gap-4">
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2 group">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center shadow-md shadow-cyan-500/20 group-hover:scale-105 transition-transform">
              <span className="font-mono font-black text-white text-base">
                eS
              </span>
            </div>
            <h1 className="text-xl md:text-2xl font-mono text-white tracking-widest font-black drop-shadow-md">
              E-Sniffer
            </h1>
          </Link>
          <span className="hidden sm:inline-block text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-white/10 text-white/60 border border-white/10 uppercase tracking-widest">
            IoT Telemetry
          </span>
        </div>

        {!isLoginPage && (
          <Nav
            chambers={chambers}
            currentChamberParam={currentChamberParam}
            isAdmin={user?.role === "ADMIN"}
            onAddChamber={() => setIsCreateModalOpen(true)}
          />
        )}

        <div className="flex items-center gap-3 ml-auto">
          <NotificationBell />
          {user ? (
            <UserMenu
              user={user}
              onAddChamber={() => setIsCreateModalOpen(true)}
            />
          ) : !isLoginPage ? (
            <Link
              href="/login"
              className="px-4 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-200 text-xs font-mono font-bold tracking-wider transition-all"
            >
              {t("detail.shell.login")}
            </Link>
          ) : null}
        </div>
      </header>

      <CreateChamberModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onChamberCreated={() => {
          setRefreshKey((k) => k + 1);
        }}
        existingChambers={chambers}
      />
    </>
  );
}
