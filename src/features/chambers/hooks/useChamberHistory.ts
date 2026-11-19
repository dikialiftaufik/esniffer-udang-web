"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  formatWibDateTime,
  toWibParts,
  wibDateTimeLocal,
} from "../../../shared/datetime.ts";
import { useAuth } from "../../auth/components/AuthProvider";
import { parseWibInput } from "../../batches/model/batch-wizard.ts";
import {
  historyMetaOf,
  nextCursorOf,
  toHistoryRows,
  type HistoryRow,
} from "../client/history.ts";
export interface ExportPanelProps {
  chamberId?: string;
  activeDeviceId?: string | null;
}
export type HistoryRangeMode =
  "1h" | "6h" | "12h" | "24h" | "7d" | "30d" | "1y" | "custom";
export function useChamberHistory({
  chamberId = "CH-01",
  activeDeviceId,
}: ExportPanelProps) {
  const searchParams = useSearchParams();

  const { apiFetch } = useAuth();

  // Legacy URL compatibility
  const resolvedChamberId =
    chamberId === "1" ? "CH-01" : chamberId === "2" ? "CH-02" : chamberId;

  // Active range from URL
  const rangeParam = searchParams.get("range") || "1h";

  const [isExporting, setIsExporting] = useState(false);

  const [exportProgress, setExportProgress] = useState<{
    bytes: number;
    totalRows: number | null;
  } | null>(null);

  const [exportError, setExportError] = useState<string | null>(null);

  // History modal state
  const [showHistory, setShowHistory] = useState(false);

  const [historyRows, setHistoryRows] = useState<HistoryRow[]>([]);

  const [nextCursor, setNextCursor] = useState<string | null>(null);

  const [isHistoryLoading, setIsHistoryLoading] = useState(false);

  const [historyError, setHistoryError] = useState<string | null>(null);

  const [snapshotWatermark, setWatermark] = useState<string | null>(null);

  const [aboveCount, setAboveCount] = useState(0);

  const [historyPage, setHistoryPage] = useState(1);

  // Tumpukan kursor per halaman: [null, cursorHal2, ...]. Kursor ditandatangani
  // server dan terikat pada jendela from/to, jadi halaman sebelumnya
  // dikunjungi ulang lewat kursor simpanan, bukan fetch ulang halaman 1.
  const cursorStackRef = useRef<(string | null)[]>([null]);

  // Jendela waktu dibekukan saat modal dibuka; halaman lanjutan wajib memakai
  // from/to yang identik atau kursor ditolak server (filter hash mismatch).
  const windowRef = useRef<{ from: string; to: string } | null>(null);

  const [activeWindow, setActiveWindow] = useState<{
    from: string;
    to: string;
  } | null>(null);

  const [historyMode, setHistoryMode] = useState<HistoryRangeMode>("24h");

  const [customFrom, setCustomFrom] = useState("");

  const [customTo, setCustomTo] = useState("");

  // Nilai input terkini (ref) agar apply ber-debounce memakai nilai terbaru.
  const customFromRef = useRef("");

  const customToRef = useRef("");

  // Filter/snapshot milik hasil yang diterapkan, terpisah dari input yang sedang diedit.
  const snapshotRef = useRef<string | null>(null);

  const historyDeviceRef = useRef<string | null>(null);

  const historyRequestRef = useRef(0);

  const historyAbortRef = useRef<AbortController | null>(null);

  /**
   * Batas rentang preset. "1 Tahun" memakai aritmetika kalender (tahun kalender
   * lalu), bukan 365 hari, agar identik dengan batas API satu tahun kalender.
   */
  const presetBounds = (
    mode: Exclude<HistoryRangeMode, "custom">,
  ): { from: Date; to: Date } => {
    const to = new Date();
    const from = new Date(to.getTime());
    if (mode === "1h") from.setTime(to.getTime() - 3_600_000);
    else if (mode === "6h") from.setTime(to.getTime() - 6 * 3_600_000);
    else if (mode === "12h") from.setTime(to.getTime() - 12 * 3_600_000);
    else if (mode === "24h") from.setTime(to.getTime() - 24 * 3_600_000);
    else if (mode === "7d") from.setTime(to.getTime() - 7 * 24 * 3_600_000);
    else if (mode === "30d") from.setTime(to.getTime() - 30 * 24 * 3_600_000);
    else if (mode === "1y") from.setUTCFullYear(from.getUTCFullYear() - 1);
    return { from, to };
  };

  const getHistoryBounds = (
    mode: HistoryRangeMode = historyMode,
    fromRaw = customFrom,
    toRaw = customTo,
  ): { from: string; to: string } | null => {
    if (mode !== "custom") {
      const { from, to } = presetBounds(mode);
      return { from: from.toISOString(), to: to.toISOString() };
    }
    if (!fromRaw || !toRaw) return null;
    const from = parseWibInput(fromRaw).date;
    const to = parseWibInput(toRaw).date;
    if (!from || !to || from >= to) return null;
    return { from: from.toISOString(), to: to.toISOString() };
  };

  const formatRangeLabel = (
    mode: HistoryRangeMode,
    bounds?: { from: string; to: string } | null,
  ): string => {
    if (bounds?.from && bounds?.to) {
      const f = new Date(bounds.from);
      const t = new Date(bounds.to);
      return `${formatWibDateTime(f)} → ${formatWibDateTime(t)}`;
    }
    if (mode === "1h") return "1 jam terakhir";
    if (mode === "6h") return "6 jam terakhir";
    if (mode === "12h") return "12 jam terakhir";
    if (mode === "24h") return "24 jam terakhir";
    if (mode === "7d") return "7 hari terakhir";
    if (mode === "30d") return "30 hari terakhir";
    if (mode === "1y") return "1 tahun terakhir";
    return "kustom";
  };

  /** Ganti rentang tabel riwayat dan muat ulang halaman 1. */
  const applyHistoryRange = (mode: HistoryRangeMode, from = "", to = "") => {
    let f = from;
    let t = to;
    if (mode === "custom") {
      f = from || customFromRef.current;
      t = to || customToRef.current;
      if (!f || !t) {
        const now = new Date();
        const sixHoursAgo = new Date(now.getTime() - 6 * 3_600_000);
        f = wibDateTimeLocal(sixHoursAgo);
        t = wibDateTimeLocal(now);
      }
    } else {
      // Preset mengisi kedua input (butir 10) — rentang efektif selalu terlihat.
      const preset = presetBounds(mode);
      f = wibDateTimeLocal(preset.from);
      t = wibDateTimeLocal(preset.to);
    }
    customFromRef.current = f;
    customToRef.current = t;
    setCustomFrom(f);
    setCustomTo(t);
    const bounds = getHistoryBounds(mode, f, t);
    if (!bounds) {
      setHistoryError(
        'Isi kedua tanggal dan jam kustom; "dari" harus sebelum "tujuan".',
      );
      return;
    }
    setHistoryMode(mode);
    setHistoryError(null);
    cursorStackRef.current = [null];
    windowRef.current = bounds;
    setActiveWindow(bounds);
    setHistoryRows([]);
    setNextCursor(null);
    void fetchHistoryPage(null, 1, true, bounds);
  };

  /** Mengedit input tidak mengubah hasil sampai tombol Terapkan Rentang ditekan. */
  const onCustomInputChange = (which: "from" | "to", value: string) => {
    if (which === "from") {
      customFromRef.current = value;
      setCustomFrom(value);
    } else {
      customToRef.current = value;
      setCustomTo(value);
    }
  };

  const getRangeBounds = () => {
    const now = new Date();
    let durationMs = 60 * 60 * 1000; // 1h default
    if (rangeParam === "30s") durationMs = 30 * 1000;
    else if (rangeParam === "1m") durationMs = 60 * 1000;
    else if (rangeParam === "15m") durationMs = 15 * 60 * 1000;
    else if (rangeParam === "6h") durationMs = 6 * 60 * 60 * 1000;
    else if (rangeParam === "24h") durationMs = 24 * 60 * 60 * 1000;

    const from = new Date(now.getTime() - durationMs);
    return { from: from.toISOString(), to: now.toISOString() };
  };

  const handleExportCsv = async (
    customBounds?: { from: string; to: string } | null,
    label?: string,
  ) => {
    setIsExporting(true);
    setExportError(null);
    setExportProgress(null);

    const bounds = customBounds ?? getRangeBounds();
    if (!bounds) {
      setExportError("Rentang waktu belum valid untuk ekspor.");
      setIsExporting(false);
      return;
    }
    const { from, to } = bounds;
    const query = new URLSearchParams({ from, to, timeZone: "Asia/Jakarta" });
    const deviceId = customBounds ? historyDeviceRef.current : activeDeviceId;
    if (deviceId) query.set("deviceId", deviceId);
    if (customBounds && snapshotRef.current !== null) {
      query.set("snapshotWatermark", snapshotRef.current);
    }

    try {
      const res = await apiFetch(
        `/api/v1/chambers/${encodeURIComponent(resolvedChamberId)}/export?${query.toString()}`,
      );

      if (res.status === 413) {
        const errJson = await res.json().catch(() => ({}));
        const msg =
          errJson?.error?.message ||
          "Rentang waktu menghasilkan data melebihi batas maksimum 200.000 baris (PAYLOAD_TOO_LARGE). Silakan persempit rentang waktu ekspor (misal: 1 jam, 6 jam, atau 12 jam).";
        setExportError(msg);
        return;
      }

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        const msg =
          errJson?.error?.message || `Gagal ekspor CSV (HTTP ${res.status})`;
        setExportError(msg);
        return;
      }

      const totalHeader = res.headers.get("x-total-count");
      const totalRows = totalHeader ? parseInt(totalHeader, 10) : null;

      let blob: Blob;
      const reader = res.body?.getReader();
      if (reader) {
        const chunks: BlobPart[] = [];
        let receivedBytes = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            receivedBytes += value.length;
            setExportProgress({
              bytes: receivedBytes,
              totalRows,
            });
          }
        }
        blob = new Blob(chunks, { type: "text/csv; charset=utf-8" });
      } else {
        blob = await res.blob();
      }

      // Download file directly
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const fileLabel = label || rangeParam;
      const stamp = (iso: string) => {
        const { date, time } = toWibParts(new Date(iso));
        return `${date}_${time.replaceAll(":", "-")}`;
      };
      a.download = `esniffer_${resolvedChamberId}_${fileLabel}_${stamp(from)}_sampai_${stamp(to)}_WIB.csv`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan jaringan saat ekspor CSV";
      setExportError(msg);
    } finally {
      setIsExporting(false);
      setExportProgress(null);
    }
  };

  const fetchHistoryPage = async (
    cursorToken?: string | null,
    page = 1,
    resetWindow = false,
    boundsOverride?: { from: string; to: string } | null,
  ) => {
    const requestId = ++historyRequestRef.current;
    historyAbortRef.current?.abort();
    const abort = new AbortController();
    historyAbortRef.current = abort;
    setIsHistoryLoading(true);
    setHistoryError(null);

    if (resetWindow || !windowRef.current) {
      const newRange = boundsOverride !== undefined || !windowRef.current;
      const bounds = boundsOverride ?? windowRef.current ?? getHistoryBounds();
      if (!bounds) {
        setHistoryError("Rentang kustom belum lengkap atau urutannya salah.");
        setIsHistoryLoading(false);
        return;
      }
      windowRef.current = bounds;
      setActiveWindow(bounds);
      snapshotRef.current = null;
      setWatermark(null);
      if (newRange) historyDeviceRef.current = activeDeviceId ?? null;
    }
    const { from, to } = windowRef.current;
    const query = new URLSearchParams({
      from,
      to,
      limit: "15",
    });
    if (cursorToken) query.set("cursor", cursorToken);
    if (historyDeviceRef.current)
      query.set("deviceId", historyDeviceRef.current);
    if (snapshotRef.current !== null)
      query.set("snapshotWatermark", snapshotRef.current);

    try {
      const res = await apiFetch(
        `/api/v1/chambers/${encodeURIComponent(resolvedChamberId)}/history?${query.toString()}`,
        { signal: abort.signal },
      );

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(
          errJson?.error?.message ||
            `Gagal memuat riwayat (HTTP ${res.status})`,
        );
      }

      const json: unknown = await res.json();
      if (requestId !== historyRequestRef.current || abort.signal.aborted)
        return;
      setHistoryRows(toHistoryRows(json));
      setNextCursor(nextCursorOf(json));
      const meta = historyMetaOf(json);
      snapshotRef.current = meta.snapshotWatermark;
      setWatermark(meta.snapshotWatermark);
      setAboveCount(meta.aboveWatermarkCount);
      setHistoryPage(page);
    } catch (err: unknown) {
      if (requestId !== historyRequestRef.current || abort.signal.aborted)
        return;
      const msg =
        err instanceof Error ? err.message : "Gagal memuat riwayat data";
      setHistoryError(msg);
    } finally {
      if (requestId === historyRequestRef.current) setIsHistoryLoading(false);
    }
  };

  // Batalkan respons yang masih tertunda ketika panel dilepas/diganti chamber.
  useEffect(() => {
    const requests = historyRequestRef;
    const abort = historyAbortRef;
    return () => {
      requests.current++;
      abort.current?.abort();
    };
  }, []);

  const handleCloseHistory = useCallback(() => {
    historyRequestRef.current++;
    historyAbortRef.current?.abort();
    setIsHistoryLoading(false);
    setShowHistory(false);
  }, []);

  const handleOpenHistory = () => {
    setShowHistory(true);
    setHistoryRows([]);
    setNextCursor(null);
    setAboveCount(0);
    setHistoryPage(1);
    cursorStackRef.current = [null];
    void fetchHistoryPage(null, 1);
  };

  const handleHistoryNext = () => {
    if (!nextCursor || isHistoryLoading) return;
    cursorStackRef.current = [...cursorStackRef.current, nextCursor];
    fetchHistoryPage(nextCursor, historyPage + 1);
  };

  const handleHistoryPrev = () => {
    if (historyPage <= 1 || isHistoryLoading) return;
    const stack = cursorStackRef.current.slice(0, -1);
    cursorStackRef.current = stack;
    fetchHistoryPage(stack[stack.length - 1] ?? null, historyPage - 1);
  };

  const handleHistoryReload = () => {
    // Snapshot baru hanya atas permintaan pengguna; batas waktu tetap sama.
    cursorStackRef.current = [null];
    setNextCursor(null);
    void fetchHistoryPage(null, 1, true);
  };

  // Standar modal: Esc menutup, klik backdrop menutup.
  useEffect(() => {
    if (!showHistory) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleCloseHistory();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [showHistory, handleCloseHistory]);
  return {
    searchParams,
    apiFetch,
    resolvedChamberId,
    rangeParam,
    isExporting,
    setIsExporting,
    exportProgress,
    setExportProgress,
    exportError,
    setExportError,
    showHistory,
    setShowHistory,
    historyRows,
    setHistoryRows,
    nextCursor,
    setNextCursor,
    isHistoryLoading,
    setIsHistoryLoading,
    historyError,
    setHistoryError,
    snapshotWatermark,
    setWatermark,
    aboveCount,
    setAboveCount,
    historyPage,
    setHistoryPage,
    cursorStackRef,
    windowRef,
    activeWindow,
    setActiveWindow,
    historyMode,
    setHistoryMode,
    customFrom,
    setCustomFrom,
    customTo,
    setCustomTo,
    customFromRef,
    customToRef,
    snapshotRef,
    historyDeviceRef,
    historyRequestRef,
    historyAbortRef,
    presetBounds,
    getHistoryBounds,
    formatRangeLabel,
    applyHistoryRange,
    onCustomInputChange,
    getRangeBounds,
    handleExportCsv,
    fetchHistoryPage,
    handleCloseHistory,
    handleOpenHistory,
    handleHistoryNext,
    handleHistoryPrev,
    handleHistoryReload,
  };
}
