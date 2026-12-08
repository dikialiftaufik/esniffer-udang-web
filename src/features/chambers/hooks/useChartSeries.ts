"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { serverNowMs } from "../../../client/client-clock";
import { useServerNow } from "../../../client/useServerNow";
import { useAuth } from "../../auth/client/AuthProvider";
import {
  EMPTY_BUFFER,
  decodeColumns,
  lastTs,
  mergeBuffers,
  tickToBuffer,
  trimBuffer,
  type SeriesBuffer,
  type SeriesColumnsDto,
} from "../client/series";
import type { StreamTick } from "./useChamberStream";

/** Selang fetch inkremental saat live. */
const INCREMENTAL_INTERVAL_MS = 10_000;
/** Tumpang tindih fetch inkremental agar baris yang terlambat masuk tertimpa. */
const OVERLAP_MS = 5000;
/** Batas atas trim: tick dari jam perangkat yang sedikit di depan tetap ikut. */
const FUTURE_SLACK_MS = 60_000;

interface UseChartSeriesArgs {
  chamberId: string;
  rangeMs: number;
  /** null = live. */
  pinned: { from: string; to: string } | null;
  streamTick: StreamTick | null;
}

/**
 * Buffer deret waktu 0,5 dtk untuk grafik: muat penuh saat chamber/rentang/pin
 * berubah, lalu live diperbarui lewat tick SSE + fetch inkremental tiap 10 dtk.
 * Tick saat jendela tersemat diabaikan; melepas pin tetap urusan pemanggil.
 */
export function useChartSeries({
  chamberId,
  rangeMs,
  pinned,
  streamTick,
}: UseChartSeriesArgs) {
  const { apiFetch } = useAuth();

  const pinnedFrom = pinned?.from ?? null;
  const pinnedTo = pinned?.to ?? null;
  const isPinned = pinnedFrom !== null && pinnedTo !== null;

  const [buffer, setBuffer] = useState<SeriesBuffer>(EMPTY_BUFFER);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);

  // Nilai terbaru untuk callback/interval tanpa memicu efek ulang.
  const bufferRef = useRef(buffer);
  const rangeMsRef = useRef(rangeMs);
  const isPinnedRef = useRef(isPinned);
  useEffect(() => {
    bufferRef.current = buffer;
    rangeMsRef.current = rangeMs;
    isPinnedRef.current = isPinned;
  });

  // Generasi muat penuh + controller aktif, untuk menolak respons usang.
  const fullGenRef = useRef(0);
  const fullAbortRef = useRef<AbortController | null>(null);
  const incAbortRef = useRef<AbortController | null>(null);
  const loadedChamberRef = useRef<string | null>(null);
  // Data dijamin utuh sampai titik ini: diisi toMs muat penuh, hanya dimajukan
  // fetch (bukan tick SSE) agar celah saat muat lambat / SSE putus ter-backfill.
  const contiguousUntilRef = useRef<number | null>(null);

  const fetchColumns = useCallback(
    async (fromMs: number, toMs: number, signal: AbortSignal) => {
      const query = new URLSearchParams({
        from: new Date(fromMs).toISOString(),
        to: new Date(toMs).toISOString(),
        bucket: "500ms",
        format: "columns",
        metrics: "mq137Raw,mq136Raw,mq4Raw",
      });
      const res = await apiFetch(
        `/api/v1/chambers/${encodeURIComponent(chamberId)}/series?${query.toString()}`,
        { signal },
      );
      if (!res.ok) {
        throw new Error(`Failed to load series (HTTP ${res.status})`);
      }
      const json = await res.json();
      return decodeColumns(json.data as SeriesColumnsDto);
    },
    [apiFetch, chamberId],
  );

  // Muat penuh: chamber, rentang, pin, atau retry/reload berubah.
  useEffect(() => {
    if (!chamberId) return;

    const gen = ++fullGenRef.current;
    const controller = new AbortController();
    fullAbortRef.current = controller;
    // Fetch inkremental yang sedang jalan jadi usang.
    incAbortRef.current?.abort();

    const load = async () => {
      if (loadedChamberRef.current !== chamberId) {
        loadedChamberRef.current = chamberId;
        setBuffer(EMPTY_BUFFER);
      }
      setIsLoading(true);
      setError(null);
      // Satu bacaan jam: dua panggilan bisa berselisih 1 ms → > 172.800 bin (422).
      const now = serverNowMs();
      const fromMs = pinnedFrom !== null ? Date.parse(pinnedFrom) : now - rangeMs;
      const toMs = pinnedTo !== null ? Date.parse(pinnedTo) : now;
      try {
        const next = await fetchColumns(fromMs, toMs, controller.signal);
        if (controller.signal.aborted || gen !== fullGenRef.current) return;
        contiguousUntilRef.current = toMs;
        // Pertahankan baris tick yang masuk selama request berjalan.
        setBuffer((prev) =>
          mergeBuffers(
            next,
            trimBuffer(prev, (lastTs(next) ?? toMs) + 1, Infinity),
          ),
        );
        setError(null);
      } catch (err: unknown) {
        if (controller.signal.aborted || gen !== fullGenRef.current) return;
        setError(
          err instanceof Error ? err.message : "Gagal menarik data deret waktu",
        );
      } finally {
        if (!controller.signal.aborted && gen === fullGenRef.current) {
          setIsLoading(false);
        }
      }
    };
    void load();

    return () => {
      controller.abort();
    };
  }, [chamberId, rangeMs, pinnedFrom, pinnedTo, reloadCount, fetchColumns]);

  // Inkremental (live saja): ambil baris baru sejak ujung buffer.
  const runIncremental = useCallback(async () => {
    if (!chamberId || isPinnedRef.current) return;
    const gen = fullGenRef.current;
    incAbortRef.current?.abort();
    const controller = new AbortController();
    incAbortRef.current = controller;

    const now = serverNowMs();
    const range = rangeMsRef.current;
    const contiguous = contiguousUntilRef.current;
    // Dijepit ke jendela: setelah tidur panjang jangan minta > rentang (422).
    const fromMs = Math.max(
      contiguous === null ? -Infinity : contiguous - OVERLAP_MS,
      now - range,
    );
    try {
      const incoming = await fetchColumns(fromMs, now, controller.signal);
      // Muat penuh baru dimulai setelah request ini → hasilnya usang.
      if (controller.signal.aborted || gen !== fullGenRef.current) return;
      contiguousUntilRef.current = now;
      setError(null); // galat muat penuh sebelumnya sudah terpulihkan
      const t = serverNowMs();
      setBuffer((prev) =>
        trimBuffer(
          mergeBuffers(prev, incoming),
          t - rangeMsRef.current,
          t + FUTURE_SLACK_MS,
        ),
      );
    } catch {
      // Gagal sesaat: buffer lama tetap, coba lagi di selang berikutnya.
    }
  }, [chamberId, fetchColumns]);

  // Selang 10 dtk, hanya saat live dan tab terlihat.
  useEffect(() => {
    if (isPinned) return;
    const id = setInterval(() => {
      if (typeof document !== "undefined" && !document.hidden) {
        void runIncremental();
      }
    }, INCREMENTAL_INTERVAL_MS);
    return () => {
      clearInterval(id);
      incAbortRef.current?.abort();
    };
  }, [isPinned, runIncremental]);

  // Tab aktif lagi: tersembunyi > rentang → muat penuh, selain itu inkremental.
  useEffect(() => {
    let hiddenAt: number | null = null;
    const onVisibility = () => {
      if (document.hidden) {
        hiddenAt = Date.now();
        return;
      }
      const since = hiddenAt;
      hiddenAt = null;
      if (isPinnedRef.current) return;
      if (since !== null && Date.now() - since > rangeMsRef.current) {
        setReloadCount((c) => c + 1);
      } else {
        void runIncremental();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [runIncremental]);

  // Tick SSE: tempel ke buffer (live saja). Fungsional agar tidak menjatuhkan data.
  useEffect(() => {
    if (!streamTick || isPinnedRef.current) return;
    const incoming = tickToBuffer(streamTick);
    if (incoming.ts.length === 0) return;
    const now = serverNowMs();
    setBuffer((prev) =>
      trimBuffer(
        mergeBuffers(prev, incoming),
        now - rangeMsRef.current,
        now + FUTURE_SLACK_MS,
      ),
    );
  }, [streamTick]);

  // Jendela: live bergeser tiap 0,5 dtk; tersemat tetap.
  const nowMs = useServerNow(500);
  const windowMs = useMemo(() => {
    if (pinnedFrom !== null && pinnedTo !== null) {
      return { fromMs: Date.parse(pinnedFrom), toMs: Date.parse(pinnedTo) };
    }
    return { fromMs: nowMs - rangeMs, toMs: nowMs };
  }, [pinnedFrom, pinnedTo, nowMs, rangeMs]);

  const retry = useCallback(() => setReloadCount((c) => c + 1), []);

  return { buffer, windowMs, isLoading, error, retry };
}
