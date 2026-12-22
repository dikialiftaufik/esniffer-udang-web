import { translate, type MessageKey } from "../../src/client/i18n/translate.ts";

/** Stub `useI18n` berbahasa Indonesia untuk komponen yang dimuat lewat harness. */
export const i18nStub = {
  useI18n: () => ({
    t: (key: MessageKey, params?: Record<string, string | number>) => translate("id", key, params),
    locale: "id" as const,
  }),
};
