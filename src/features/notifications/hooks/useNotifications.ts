"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../../auth/client/AuthProvider";

export interface NotificationItem {
  id: string;
  kind: string;
  message: string;
  readAt: string | null;
  createdAt: string;
  batchId: string | null;
  sessionId: string | null;
}

export interface NotificationsState {
  /** `false` sebelum login; tampilan lonceng sebaiknya tidak dirender. */
  isSignedIn: boolean;
  unreadCount: number;
  items: NotificationItem[];
  hasMore: boolean;
  isLoading: boolean;
  /** Halaman riwayat terakhir gagal dimuat. */
  hasError: boolean;
  /** Ambil ulang halaman pertama riwayat. */
  reload: () => void;
  loadMore: () => void;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  audioEnabled: boolean;
  setAudioEnabled: (enabled: boolean) => void;
  /** Notifikasi yang sedang ditampilkan sebagai peringatan modal. */
  alert: NotificationItem | null;
  /** Tutup peringatan; `markAsRead` juga menandainya sudah dibaca. */
  dismissAlert: (markAsRead: boolean) => void;
}

const UNREAD_POLL_MS = 30_000;
const PAGE_SIZE = "10";
const ALERT_SOUND = "/assets/Better Call Saul Ringtone.mp3";

/**
 * Data lonceng notifikasi: hitungan belum dibaca (diperbarui tiap 30 detik),
 * riwayat berhalaman yang dimuat saat panel pertama kali dibuka, tandai baca,
 * dan audio peringatan. Dipakai lonceng lama dan panel navbar v2.
 */
export function useNotifications(isOpen: boolean): NotificationsState {
  const { user, apiFetch } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [cursor, setCursor] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [alert, setAlert] = useState<NotificationItem | null>(null);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const historyFetchedRef = useRef(false);
  const countFetchedRef = useRef(false);

  const fetchUnreadCount = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiFetch("/api/v1/notifications/unread-count");
      if (res.ok) {
        const json = await res.json();
        setUnreadCount(json.data.count);
      }
    } catch {
      // Hitungan berikutnya dicoba lagi pada siklus polling.
    }
  }, [user, apiFetch]);

  const fetchPage = useCallback(
    async (isLoadMore: boolean) => {
      if (!user || isLoading) return;
      setIsLoading(true);
      try {
        const params = new URLSearchParams({ limit: PAGE_SIZE });
        if (isLoadMore && cursor) params.set("cursor", cursor);
        const res = await apiFetch(`/api/v1/notifications?${params}`);
        if (!res.ok) {
          setHasError(true);
          return;
        }
        const json = await res.json();
        setItems((prev) => (isLoadMore ? [...prev, ...json.data] : json.data));
        setHasMore(!!json.meta.nextCursor);
        setCursor(json.meta.nextCursor);
        setHasError(false);
      } catch {
        setHasError(true);
      } finally {
        setIsLoading(false);
      }
    },
    [user, apiFetch, cursor, isLoading],
  );

  const markRead = useCallback(
    async (id: string) => {
      try {
        const res = await apiFetch(`/api/v1/notifications/${id}/read`, {
          method: "PATCH",
        });
        if (res.ok) {
          const readAt = new Date().toISOString();
          setItems((prev) => prev.map((n) => (n.id === id ? { ...n, readAt } : n)));
          await fetchUnreadCount();
        }
      } catch {
        // Tetap belum dibaca; pengguna bisa mencoba lagi.
      }
    },
    [apiFetch, fetchUnreadCount],
  );

  const markAllRead = useCallback(async () => {
    try {
      const res = await apiFetch("/api/v1/notifications/read-all", {
        method: "PATCH",
      });
      if (res.ok) {
        const readAt = new Date().toISOString();
        setItems((prev) => prev.map((n) => (n.readAt ? n : { ...n, readAt })));
        await fetchUnreadCount();
      }
    } catch {
      // Tetap belum dibaca; pengguna bisa mencoba lagi.
    }
  }, [apiFetch, fetchUnreadCount]);

  // Hitungan belum dibaca: sekali saat login, lalu tiap 30 detik.
  useEffect(() => {
    if (!user) return;
    if (!countFetchedRef.current) {
      countFetchedRef.current = true;
      void fetchUnreadCount();
    }
    const interval = setInterval(fetchUnreadCount, UNREAD_POLL_MS);
    return () => clearInterval(interval);
  }, [user, fetchUnreadCount]);

  // Riwayat dimuat sekali, saat panel pertama kali dibuka.
  useEffect(() => {
    if (isOpen && !historyFetchedRef.current && items.length === 0) {
      historyFetchedRef.current = true;
      void fetchPage(false);
    }
  }, [isOpen, fetchPage, items.length]);

  // Audio disiapkan setelah pengguna mengaktifkannya (kebijakan autoplay).
  useEffect(() => {
    if (!audioEnabled) return;
    const audio = new Audio(ALERT_SOUND);
    audio.loop = true;
    audio.volume = 0.6;
    audioRef.current = audio;
    return () => {
      audio.pause();
      audioRef.current = null;
    };
  }, [audioEnabled]);

  // Bunyi selama peringatan terbuka.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (alert && audioEnabled) {
      audio.play().catch(() => {
        // Autoplay diblokir sampai pengguna berinteraksi.
      });
    } else {
      audio.pause();
      audio.currentTime = 0;
    }
  }, [alert, audioEnabled]);

  const dismissAlert = useCallback(
    (markAsRead: boolean) => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
      if (markAsRead && alert) void markRead(alert.id);
      setAlert(null);
    },
    [alert, markRead],
  );

  return {
    isSignedIn: !!user,
    unreadCount,
    items,
    hasMore,
    isLoading,
    hasError,
    reload: () => void fetchPage(false),
    loadMore: () => void fetchPage(true),
    markRead,
    markAllRead,
    audioEnabled,
    setAudioEnabled,
    alert,
    dismissAlert,
  };
}
