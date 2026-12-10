"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MessageKey } from "../../../client/i18n/translate.ts";
import { toWibParts } from "../../../shared/time/datetime.ts";
import { useAuth } from "../../auth/client/AuthProvider";
import { historyMetaOf, toHistoryRows, type HistoryRow } from "../client/history.ts";
import {
  DEFAULT_PAGE_SIZE,
  freezeKey,
  pageQuery,
  type SortField,
  type SortOrder,
} from "../client/history-table.ts";
import type { TimeWindow } from "../client/ranges.ts";

interface UseHistoryTableArgs {
  /** Kosong = belum boleh mengambil. */
  chamberId: string;
  /** Perangkat yang sama dengan kartu dan grafik; null = semua perangkat. */
  deviceId: string | null;
  /** Jendela tunggal halaman; yang dipakai tabel hanyalah salinan bekunya. */
  window: TimeWindow;
}

/** Batas yang dibekukan saat tabel dibuka, rentang berubah, atau Refresh. */
interface Frozen {
  from: string;
  to: string;
  deviceId: string | null;
}

const stamp = (iso: string) => {
  const { date, time } = toWibParts(new Date(iso));
  return `${date}_${time.replaceAll(":", "-")}`;
};

/**
 * Tabel riwayat bernomor halaman. Jendela dan `snapshotWatermark` dibekukan
 * saat tabel dibuka, rentang/mode/perangkat berubah, atau Refresh; halaman,
 * urutan, ukuran halaman, dan CSV memakai batas yang sama. Respons untuk batas
 * yang lebih lama tidak pernah menimpa yang lebih baru (AbortController +
 * nomor permintaan).
 */
export function useHistoryTable({ chamberId, deviceId, window: timeWindow }: UseHistoryTableArgs) {
  const { apiFetch } = useAuth();
  const [frozen, setFrozen] = useState<Frozen | null>(null);
  const [epoch, setEpoch] = useState(0);
  const [page, setPageState] = useState(1);
  const [pageSize, setPageSizeState] = useState<number>(DEFAULT_PAGE_SIZE);
  const [sort, setSortField] = useState<SortField>("measuredAt");
  const [order, setOrder] = useState<SortOrder>("desc");

  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [aboveCount, setAboveCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<MessageKey | null>(null);

  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<MessageKey | null>(null);
  const [exportSaved, setExportSaved] = useState(false);

  // Nilai terbaru untuk efek pembekuan tanpa memicunya tiap detik.
  const windowRef = useRef(timeWindow);
  useEffect(() => {
    windowRef.current = timeWindow;
  });
  const frozenRef = useRef<Frozen | null>(null);
  const snapshotRef = useRef<string | null>(null);
  const requestRef = useRef(0);
  const key = freezeKey(timeWindow);

  // Lingkup baru (chamber/perangkat/jendela): baris dan total lama milik data
  // lain, jadi dikosongkan saat render ini juga; galat atau CSV tidak boleh
  // memakainya. Refresh (lingkup sama) mempertahankan baris lama (redup)
  // sampai halaman baru datang.
  const scope = JSON.stringify([chamberId, deviceId, key]);
  const [shownScope, setShownScope] = useState(scope);
  if (shownScope !== scope) {
    setShownScope(scope);
    setRows([]);
    setTotal(null);
    setAboveCount(0);
    setIsLoading(true);
    setError(null);
  }

  // Bekukan jendela baru: chamber, perangkat, rentang/mode, atau Refresh berubah.
  useEffect(() => {
    if (!chamberId) return;
    const { fromMs, toMs } = windowRef.current;
    const next = {
      from: new Date(fromMs).toISOString(),
      to: new Date(toMs).toISOString(),
      deviceId,
    };
    frozenRef.current = next;
    snapshotRef.current = null;
    setFrozen(next);
    setPageState(1);
    setExportError(null);
    setExportSaved(false);
  }, [chamberId, deviceId, key, epoch]);

  useEffect(() => {
    if (!chamberId || !frozen) return;
    const requestId = ++requestRef.current;
    const controller = new AbortController();
    const query = pageQuery({
      ...frozen,
      page,
      pageSize,
      sort,
      order,
      snapshot: snapshotRef.current,
    });
    void (async () => {
      setIsLoading(true);
      setError(null);
      try {
        const res = await apiFetch(
          `/api/v1/chambers/${encodeURIComponent(chamberId)}/history?${query.toString()}`,
          { signal: controller.signal },
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json: unknown = await res.json();
        if (requestId !== requestRef.current) return;
        const meta = historyMetaOf(json);
        snapshotRef.current ??= meta.snapshotWatermark;
        const reported = (json as { meta?: { total?: unknown } } | null)?.meta?.total;
        setRows(toHistoryRows(json));
        setTotal(typeof reported === "number" && reported >= 0 ? reported : 0);
        setAboveCount(meta.aboveWatermarkCount);
        setIsLoading(false);
      } catch {
        if (requestId !== requestRef.current || controller.signal.aborted) return;
        setError("table.error");
        setIsLoading(false);
      }
    })();
    return () => controller.abort();
  }, [apiFetch, chamberId, frozen, page, pageSize, sort, order]);

  const setPage = useCallback((next: number) => setPageState(Math.max(1, next)), []);
  const setPageSize = useCallback((size: number) => {
    setPageSizeState(size);
    setPageState(1);
  }, []);
  const setSort = useCallback(
    (field: SortField) => {
      // Kolom yang sama membalik arah; kolom baru mulai dari yang terbesar/terbaru.
      setOrder(field === sort && order === "desc" ? "asc" : "desc");
      setSortField(field);
      setPageState(1);
    },
    [sort, order],
  );
  // Memuat sejak klik, tanpa sekejap kotak "kosong" (total 0) atau galat lama.
  const refresh = useCallback(() => {
    setIsLoading(true);
    setError(null);
    setEpoch((n) => n + 1);
  }, []);

  const downloadCsv = useCallback(async () => {
    const bounds = frozenRef.current;
    if (!bounds || !chamberId) return;
    setIsExporting(true);
    setExportError(null);
    setExportSaved(false);
    const query = new URLSearchParams({
      from: bounds.from,
      to: bounds.to,
      timeZone: "Asia/Jakarta",
    });
    if (bounds.deviceId) query.set("deviceId", bounds.deviceId);
    if (snapshotRef.current !== null) {
      query.set("snapshotWatermark", snapshotRef.current);
    }
    try {
      const res = await apiFetch(
        `/api/v1/chambers/${encodeURIComponent(chamberId)}/export?${query.toString()}`,
      );
      if (!res.ok) {
        setExportError(res.status === 413 ? "table.csvTooLarge" : "table.csvError");
        return;
      }
      const url = window.URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `esniffer_${chamberId}_${stamp(bounds.from)}_sampai_${stamp(bounds.to)}_WIB.csv`;
      document.body.appendChild(link);
      link.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(link);
      setExportSaved(true);
    } catch {
      setExportError("table.csvError");
    } finally {
      setIsExporting(false);
    }
  }, [apiFetch, chamberId]);

  return {
    rows,
    total,
    page,
    pageSize,
    sort,
    order,
    isLoading,
    error,
    aboveCount,
    setPage,
    setPageSize,
    setSort,
    refresh,
    downloadCsv,
    isExporting,
    exportError,
    exportSaved,
  };
}
