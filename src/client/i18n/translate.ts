/**
 * Kamus dua bahasa untuk dashboard dan navbarnya. Kunci ditentukan oleh
 * `id.json`; `en.json` wajib memuat kunci dan placeholder yang sama.
 */
import en from "./en.json" with { type: "json" };
import id from "./id.json" with { type: "json" };

export type Locale = "id" | "en";
export type MessageKey = keyof typeof id;

const DICTIONARIES: Record<Locale, Record<MessageKey, string>> = { id, en };

/** Teks untuk `key`; `{nama}` diisi dari `params`, tanpa nilai dibiarkan utuh. */
export function translate(
  locale: Locale,
  key: MessageKey,
  params: Record<string, string | number> = {},
): string {
  return DICTIONARIES[locale][key].replace(
    /\{(\w+)\}/g,
    (hole, name: string) => String(params[name] ?? hole),
  );
}
