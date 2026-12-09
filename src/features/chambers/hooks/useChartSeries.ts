"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { serverNowMs } from "../../../client/client-clock";
import { useServerNow } from "../../../client/useServerNow";
import { useAuth } from "../../auth/client/AuthProvider";
import {
  EMPTY_BUFFER,
  STEP_MS,
  decodeColumns,
  lastTs,
  mergeBuffers,
  tickToBuffer,
  trimBuffer,
  type SeriesBuffer,
  type SeriesColumnsDto,
} from "../client/series";
import { bucketFor } from "../client/ranges";
import { FUTURE_SLACK_MS } from "../client/range-summary";
import type { StreamTick } from "./useChamberStream";

/** Selang fetch inkremental saat live. */
const INCREMENTAL_INTERVAL_MS = 10_000;
/** Tumpang tindih minimum fetch inkremental agar baris yang terlambat masuk tertimpa. */
const OVERLAP_MS = 5000;

interface UseChartSeriesArgs {
  chamberId: string;
  rangeMs: number;
  /** null = live. */
  pinned: { from: string; to: string } | null;
  streamTick: StreamTick | null;
  /** Perangkat yang sama dengan ringkasan (tile/penanda); null = semua perangkat chamber. */
  deviceId?: string | null;
}

/**
 * Buffer deret waktu untuk grafik: muat penuh saat chamber/rentang/pin berubah,
 * lalu live diperbarui lewat tick SSE + fetch inkremental tiap 10 dtk. Langkah
 * bucket mengikuti panjang jendela (`bucketFor`): 0,5 dtk sampai 1 hari, lebih
 * besar di atasnya; tick SSE hanya digabung pada bucket 0,5 dtk.
 * Tick saat jendela tersemat diabaikan; melepas pin tetap urusan pemanggil.
 */
export function useChartSeries({
  chamberId,
  rangeMs,
  pinned,
  streamTick,
  deviceId = null,
}: UseChartSeriesArgs) {
  const { apiFetch } = useAuth();

  const pinnedFrom = pinned?.from ?? null;
  const pinnedTo = pinned?.to ?? null;
  const isPinned = pinnedFrom !== null && pinnedTo !== null;
  const spanMs = isPinned ? Date.parse(pinnedTo) - Date.parse(pinnedFrom) : rangeMs;
  const { bucket, stepMs } = bucketFor(spanMs);

  const [buffer, setBuffer] = useState<SeriesBuffer>(EMPTY_BUFFER);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);

  // Nilai terbaru untuk callback/interval tanpa memicu efek ulang.
  const bufferRef = useRef(buffer);
  const rangeMsRef = useRef(rangeMs);
  const isPinnedRef = useRef(isPinned);
  const stepMsRef = useRef(stepMs);
  const deviceIdRef = useRef(deviceId);
  useEffect(() => {
    bufferRef.current = buffer;
    rangeMsRef.current = rangeMs;
    isPinnedRef.current = isPinned;
    stepMsRef.current = stepMs;
    deviceIdRef.current = deviceId;
  });

  // Generasi muat penuh + controller aktif, untuk menolak respons usang.
  const fullGenRef = useRef(0);
  const fullAbortRef = useRef<AbortController | null>(null);
  const incAbortRef = useRef<AbortController | null>(null);
  // Buffer milik chamber + perangkat + langkah bucket ini; berubah → dikosongkan (resolusi beda).
  const loadedKeyRef = useRef<string | null>(null);
  // Data dijamin utuh sampai titik ini: diisi toMs muat penuh, hanya dimajukan
  // fetch (bukan tick SSE) agar celah saat muat lambat / SSE putus ter-backfill.
  const contiguousUntilRef = useRef<number | null>(null);

  const fetchColumns = useCallback(
    async (fromMs: number, toMs: number, signal: AbortSignal) => {
      const query = new URLSearchParams({
        from: new Date(fromMs).toISOString(),
        to: new Date(toMs).toISOString(),
        bucket,
        format: "columns",
        metrics: "mq137Raw,mq136Raw,mq4Raw,temperatureC,humidityPercent",
      });
      if (deviceId) query.set("deviceId", deviceId);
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
    [apiFetch, chamberId, bucket, deviceId],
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
      const key = `${chamberId}|${deviceId ?? ""}|${stepMs}`;
      if (loadedKeyRef.current !== key) {
        loadedKeyRef.current = key;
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
  }, [chamberId, deviceId, rangeMs, stepMs, pinnedFrom, pinnedTo, reloadCount, fetchColumns]);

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
    // Mulai di awal bucket supaya bucket pertama dihitung utuh, bukan sebagian.
    const overlapMs = Math.max(OVERLAP_MS, stepMs);
    const aligned =
      contiguous === null
        ? -Infinity
        : Math.floor((contiguous - overlapMs) / stepMs) * stepMs;
    // Dijepit ke jendela: setelah tidur panjang jangan minta > rentang (422).
    const fromMs = Math.max(aligned, now - range);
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
  }, [chamberId, fetchColumns, stepMs]);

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
    // Tick 0,5 dtk tidak cocok dengan bucket yang lebih besar: ditunggu fetch inkremental.
    if (!streamTick || isPinnedRef.current || stepMsRef.current !== STEP_MS) return;
    // Tick perangkat lain bukan bagian deret ini.
    const device = deviceIdRef.current;
    if (device && streamTick.device?.id && streamTick.device.id !== device) return;
    const incoming = tickToBuffer(streamTick, STEP_MS);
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

  return { buffer, windowMs, stepMs, isLoading, error, retry };
}
