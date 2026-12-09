"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useI18n } from "../../../client/i18n/I18nProvider";
import { useAuth } from "../../../features/auth/client/AuthProvider";
import CreateChamberModal from "../../../features/chambers/components/CreateChamberModal";
import AccountMenu from "./AccountMenu";
import ChamberMenu, { type RoomItem, type RoomsState } from "./ChamberMenu";
import LanguageMenu from "./LanguageMenu";
import NotificationPanel from "./NotificationPanel";
import ThemeToggle from "./ThemeToggle";

/**
 * Navbar dashboard v2 (tinggi 72 px, radius 16, grid `1fr auto 1fr`): logo,
 * Ruang Deteksi + Batch, lalu bahasa, tema, lonceng, dan akun.
 *
 * Layar sempit: 768–1023 px tetap satu baris (nama bahasa disembunyikan, hanya
 * bendera). Di bawah 768 px menu utama pindah ke baris kedua selebar header
 * dan logo tinggal ikon (nama tetap di label tautan), semua target tetap 44 px.
 */
export default function DashboardHeader() {
  const { t } = useI18n();
  const pathname = usePathname();
  const { user, apiFetch } = useAuth();
  const [rooms, setRooms] = useState<RoomsState>({ status: "loading" });
  const [refreshKey, setRefreshKey] = useState(0);
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const parts = pathname?.split("/") ?? [];
  const currentChamberParam =
    parts[1] === "chamber" && parts[2] ? decodeURIComponent(parts[2]) : null;

  useEffect(() => {
    if (!user) return;
    let isMounted = true;
    const load = async () => {
      try {
        const res = await apiFetch("/api/v1/chambers?active=true&limit=50");
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (!isMounted) return;
        const list: RoomItem[] = Array.isArray(json.data) ? json.data : [];
        // Chamber debug/test (kode DBG…) tidak ditampilkan, sama seperti AppHeader.
        setRooms({
          status: "ready",
          rooms: list
            .filter((c) => !/^dbg/i.test(c.code))
            .map((c) => ({ ...c, deviceNames: c.deviceNames ?? [] })),
        });
      } catch {
        if (isMounted) setRooms({ status: "error" });
      }
    };
    void load();
    return () => {
      isMounted = false;
    };
  }, [user, apiFetch, refreshKey]);

  const reloadRooms = () => {
    setRooms({ status: "loading" });
    setRefreshKey((k) => k + 1);
  };

  return (
    <>
      <header className="box-border grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 rounded-2xl border border-[var(--bd)] bg-[var(--nav)] px-3 py-2.5 md:h-[72px] md:grid-cols-[auto_1fr_auto] md:gap-x-4 md:px-5 md:py-0 lg:grid-cols-[1fr_auto_1fr]">
        <Link
          href="/"
          aria-label={t("nav.home")}
          className="inline-flex items-center justify-self-start"
        >
          {/* Dua logo; tema aktif menyembunyikan salah satunya lewat theme.css. */}
          <Image
            src="/logo-esniffer-v2.png"
            alt=""
            width={127}
            height={44}
            priority
            className="v2-logo-light block h-11 w-auto max-sm:w-11 max-sm:object-cover max-sm:object-left"
          />
          <Image
            src="/logo-esniffer-v2-dark.png"
            alt=""
            width={127}
            height={44}
            className="v2-logo-dark block h-11 w-auto max-sm:w-11 max-sm:object-cover max-sm:object-left"
          />
        </Link>

        <nav
          aria-label={t("nav.mainMenu")}
          className="order-last col-span-2 flex gap-1 border-t border-[var(--bd)] pt-2 md:order-none md:col-span-1 md:justify-self-center md:border-t-0 md:pt-0"
        >
          <ChamberMenu
            rooms={rooms}
            currentChamberParam={currentChamberParam}
            isAdmin={user?.role === "ADMIN"}
            onAddRoom={() => setIsCreateOpen(true)}
            onRetry={reloadRooms}
          />
          <Link
            href="/batches"
            className="inline-flex min-h-11 items-center rounded-[10px] border-b-[3px] border-transparent px-[18px] text-[15px] font-semibold text-[var(--lab)] no-underline hover:bg-[var(--hov)]"
          >
            {t("nav.batch")}
          </Link>
        </nav>

        <div className="flex items-center justify-end gap-2 md:gap-2.5">
          <LanguageMenu />
          <ThemeToggle />
          <NotificationPanel />
          {user && (
            <AccountMenu user={user} onAddRoom={() => setIsCreateOpen(true)} />
          )}
        </div>
      </header>

      <CreateChamberModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onChamberCreated={() => setRefreshKey((k) => k + 1)}
        existingChambers={rooms.status === "ready" ? rooms.rooms : []}
      />
    </>
  );
}
