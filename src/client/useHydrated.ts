"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * `false` saat render server dan hidrasi, `true` sesudahnya. Teks yang
 * bergantung pada jam (jam server, jendela waktu live) baru ditulis setelah
 * hidrasi, supaya HTML server dan render pertama klien tidak berbeda.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
