/**
 * Nama tampil chamber. Nama bawaan berpola "Chamber {nomor}" diterjemahkan
 * ("Ruang Deteksi 1" dalam bahasa Indonesia); nama lain yang diketik admin
 * ditampilkan apa adanya.
 */

import type { MessageKey } from "./translate.ts";

type Translate = (key: MessageKey, params?: Record<string, string | number>) => string;

const DEFAULT_NAME = /^chamber\s+(\S+)$/i;

export function chamberDisplayName(name: string, t: Translate): string {
  const match = DEFAULT_NAME.exec(name.trim());
  return match ? t("page.chamberFallback", { id: match[1] }) : name;
}
