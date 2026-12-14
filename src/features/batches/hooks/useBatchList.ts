"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MessageKey } from "../../../client/i18n/translate.ts";
import type { BatchListItem, BatchListMeta } from "../../../shared/dataset/batch-list.ts";
import { useAuth } from "../../auth/client/AuthProvider";
import { apiQuery, readListState, writeListState, type ListState } from "../client/batch-list.ts";

interface Loaded {
  key: string;
  items: BatchListItem[];
  meta: BatchListMeta | null;
  error: MessageKey | null;
}

/**
 * Daftar Kelompok: state di query URL (bisa dibagikan, tombol Back berfungsi)
 * dan data satu halaman dari server.
 */
export function useBatchList() {
  const { user, apiFetch } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const state = useMemo(() => readListState(searchParams), [searchParams]);
  const query = apiQuery(state).toString();

  const [version, setVersion] = useState(0);
  const [loaded, setLoaded] = useState<Loaded>({ key: "", items: [], meta: null, error: null });
  const requestRef = useRef(0);
  const key = `${query}#${version}`;

  const set = useCallback(
    (patch: Partial<ListState>) => {
      // Filter atau urutan baru membuat nomor halaman lama tak bermakna.
      const next: ListState = { ...state, page: 1, ...patch };
      const text = writeListState(next).toString();
      router.replace(text ? `${pathname}?${text}` : pathname, { scroll: false });
    },
    [state, router, pathname],
  );

  const signedIn = Boolean(user);
  useEffect(() => {
    if (!signedIn) return;
    const requestId = ++requestRef.current;
    const controller = new AbortController();
    void (async () => {
      try {
        const res = await apiFetch(`/api/v1/batches?${query}`, { signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = (await res.json()) as { data: BatchListItem[]; meta: BatchListMeta };
        if (requestId !== requestRef.current) return;
        setLoaded({ key, items: json.data, meta: json.meta, error: null });
      } catch {
        if (requestId !== requestRef.current || controller.signal.aborted) return;
        setLoaded({ key, items: [], meta: null, error: "batchList.error" });
      }
    })();
    return () => controller.abort();
  }, [apiFetch, signedIn, query, key]);

  // Halaman melewati yang terakhir (data berkurang, tautan lama): pindah ke sana.
  const current = loaded.key === key;
  const meta = loaded.meta;
  const lastPage = meta ? Math.max(1, Math.ceil(meta.total / meta.pageSize)) : null;
  const overshoot = current && lastPage !== null && state.page > lastPage;
  useEffect(() => {
    if (overshoot && lastPage !== null) set({ page: lastPage });
  }, [overshoot, lastPage, set]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  return {
    state,
    items: loaded.items,
    meta,
    isLoading: !current || overshoot,
    error: current ? loaded.error : null,
    set,
    reload,
  };
}
