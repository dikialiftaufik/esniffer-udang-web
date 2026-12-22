"use client";

import { useState } from "react";
import type { EndScope } from "../components/EndTestingDialog";

interface UseEndTestingArgs {
  batchId: string;
  /** POST JSON yang melempar pesan galat server. */
  callJson: (url: string, payload: unknown) => Promise<unknown>;
  refresh: () => void;
}

/** State dialog "Akhiri pengujian" di halaman detail batch. */
export function useEndTesting({ batchId, callJson, refresh }: UseEndTestingArgs) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const show = () => {
    setError(null);
    setOpen(true);
  };
  const cancel = () => setOpen(false);
  const confirm = async (scope: EndScope) => {
    setBusy(true);
    setError(null);
    try {
      await callJson(`/api/v1/batches/${encodeURIComponent(batchId)}/end-testing`, { scope });
      setOpen(false);
      setDone(true);
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengakhiri pengujian");
    } finally {
      setBusy(false);
    }
  };

  return { open, busy, error, done, dismissDone: () => setDone(false), show, cancel, confirm };
}
