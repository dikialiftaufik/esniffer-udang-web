"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../../auth/client/AuthProvider";

interface Held<T> {
  identity: string;
  data: T | null;
  error: string | null;
}

/** Satu permintaan: alamatnya, dan penyesuaian atas jawabannya (bila ada). */
export interface PolledRequest<T> {
  url: string;
  adjust?: (data: T) => T;
}

interface UsePolledDataArgs<T> {
  /**
   * Pemilik data (chamber, rentang, …). Berubah → siklus dimulai ulang dan data
   * pemilik lama tidak pernah tampil. Null = tidak aktif.
   */
  identity: string | null;
  /** Perubahan di luar `identity` yang juga memulai ulang siklus. */
  cycle?: string;
  /** Selang antar-permintaan, dihitung setelah yang lama selesai; null = sekali. */
  intervalMs: number | null;
  /** Dipanggil setiap permintaan dimulai; selalu memakai nilai render terbaru. */
  request: () => PolledRequest<T>;
}

/**
 * Mengambil JSON `{ data }` dari satu alamat dan mengulanginya. Permintaan
 * berikutnya baru dijadwalkan setelah yang sebelumnya selesai, jadi permintaan
 * lambat tidak menumpuk. Jawaban yang usang (pemilik berganti, siklus dimulai
 * ulang) dibuang lewat `AbortController` dan nomor siklus.
 */
export function usePolledData<T>({
  identity,
  cycle = "",
  intervalMs,
  request,
}: UsePolledDataArgs<T>) {
  const { apiFetch } = useAuth();
  const [held, setHeld] = useState<Held<T> | null>(null);
  const [reloadCount, setReloadCount] = useState(0);

  // Nilai terbaru untuk siklus yang berjalan tanpa memulainya ulang.
  const apiFetchRef = useRef(apiFetch);
  const requestRef = useRef(request);
  useEffect(() => {
    apiFetchRef.current = apiFetch;
    requestRef.current = request;
  });
  const cycleRef = useRef(0);

  useEffect(() => {
    if (identity === null) return;
    const number = ++cycleRef.current;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const isCurrent = () => !controller.signal.aborted && number === cycleRef.current;

    const run = async () => {
      timer = null;
      const { url, adjust } = requestRef.current();
      try {
        const res = await apiFetchRef.current(url, { signal: controller.signal });
        if (!res.ok) throw new Error(`Gagal memuat data (HTTP ${res.status})`);
        const json = await res.json();
        if (!isCurrent()) return;
        const data = json.data as T;
        setHeld({ identity, data: adjust ? adjust(data) : data, error: null });
      } catch (err: unknown) {
        if (!isCurrent()) return;
        const error = err instanceof Error ? err.message : "Gagal memuat data";
        // Data lama pemilik yang sama tetap dipakai; galat hanya ditandai.
        setHeld((prev) => ({
          identity,
          data: prev?.identity === identity ? prev.data : null,
          error,
        }));
      }
      if (isCurrent() && intervalMs !== null) timer = setTimeout(run, intervalMs);
    };
    void run();

    return () => {
      controller.abort();
      if (timer !== null) clearTimeout(timer);
    };
  }, [identity, cycle, intervalMs, reloadCount]);

  /** Mengubah data yang sedang tampil (tick SSE); tanpa data tidak berbuat apa-apa. */
  const update = useCallback(
    (change: (data: T) => T) => {
      setHeld((prev) =>
        prev && prev.identity === identity && prev.data !== null
          ? { ...prev, data: change(prev.data) }
          : prev,
      );
    },
    [identity],
  );

  const retry = useCallback(() => {
    setHeld((prev) => (prev ? { ...prev, error: null } : prev));
    setReloadCount((count) => count + 1);
  }, []);

  const own = held !== null && held.identity === identity ? held : null;
  const data = own?.data ?? null;
  const error = own?.error ?? null;
  return {
    data,
    error,
    isLoading: identity !== null && data === null && error === null,
    update,
    retry,
  };
}
