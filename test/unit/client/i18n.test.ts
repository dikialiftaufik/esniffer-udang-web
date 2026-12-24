import { errorText } from "../../../src/client/i18n/error-text.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import en from "../../../src/client/i18n/en.json" with { type: "json" };
import id from "../../../src/client/i18n/id.json" with { type: "json" };
import {
  formatClock,
  formatDateTime,
  formatDay,
  formatLongDay,
  formatNumber,
  formatShortDate,
} from "../../../src/client/i18n/format.ts";
import * as translateModule from "../../../src/client/i18n/translate.ts";
import type { MessageKey } from "../../../src/client/i18n/translate.ts";
import { createReactHarness, type Element } from "../../helpers/react-harness.ts";

const { translate } = translateModule;

test("id dan en punya kunci dan placeholder yang sama", () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(id).sort());
  const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
  for (const k of Object.keys(id) as MessageKey[])
    assert.deepEqual(holes(en[k]), holes(id[k]), k);
});

test("translate mengisi placeholder", () => {
  assert.equal(
    translate("id", "panel.liveCadence", { interval: "0,5 dtk" }),
    "Terkini · data tiap ±0,5 dtk",
  );
});

test("format angka mengikuti bahasa", () => {
  assert.equal(formatNumber("id", 2324, 0), "2.324");
  assert.equal(formatNumber("en", 30.6, 1), "30.6");
  assert.equal(formatNumber("id", null, 0), "—");
  assert.equal(formatNumber("id", Number.NaN, 0), "—");
  assert.equal(formatNumber("en", Number.POSITIVE_INFINITY, 1), "—");
  assert.equal(formatNumber("en", Number.NEGATIVE_INFINITY, 1), "—");
});

test("format waktu selalu WIB dan nama hari/bulan mengikuti bahasa", () => {
  // 16/08/2026 17:00 UTC = tengah malam 17/08/2026 di Jakarta.
  const ms = Date.UTC(2026, 7, 16, 17, 0, 0);
  assert.equal(formatClock(ms), "00:00:00");
  assert.equal(formatDateTime("id", ms), "17 Agu 2026 00:00:00");
  assert.equal(formatDateTime("en", ms), "17 Aug 2026 00:00:00");
  assert.equal(formatDay("id", ms), "Senin, 17 Agu 2026");
  assert.equal(formatDay("en", ms), "Monday, 17 Aug 2026");
});

test("tanggal panjang tooltip memakai nama bulan lengkap (WIB)", () => {
  const ms = Date.UTC(2026, 7, 16, 17, 0, 0);
  assert.equal(formatLongDay("id", ms), "Senin, 17 Agustus 2026");
  assert.equal(formatLongDay("en", ms), "Monday, 17 August 2026");
  // 16:59:59 UTC masih 16 Agustus di Jakarta.
  assert.equal(formatLongDay("id", ms - 1000), "Minggu, 16 Agustus 2026");
});

test("tanggal pendek sumbu X tanpa tahun", () => {
  const ms = Date.UTC(2026, 11, 8, 6, 0, 0);
  assert.equal(formatShortDate("id", ms), "8 Des");
  assert.equal(formatShortDate("en", ms), "8 Dec");
});

interface I18n {
  locale: string;
  setLocale(locale: "id" | "en"): void;
  t(key: MessageKey): string;
}

function mountProvider(localStorage: object) {
  const harness = createReactHarness();
  const document = { documentElement: { lang: "id" } };
  const { I18nProvider } = harness.load<{
    I18nProvider: (props: { children: unknown }) => Element;
  }>(
    "src/client/i18n/I18nProvider.tsx",
    { "./translate.ts": translateModule },
    { localStorage, document },
  );
  const instance = harness.mount(() => I18nProvider({ children: null }));
  const value = () => instance.render().props.value as I18n;
  // Nilai render terakhir, tanpa memaksa render: hanya berubah bila provider
  // dirender ulang karena notifikasi store bahasa.
  const rendered = () => instance.current.props.value as I18n;
  return { value, rendered, document };
}

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, next: string) => void data.set(key, next),
  };
}

test("bahasa bawaan id; pilihan disimpan dan dipasang di <html lang>", () => {
  const storage = memoryStorage();
  const { value, rendered, document } = mountProvider(storage);
  assert.equal(value().locale, "id");
  assert.equal(document.documentElement.lang, "id");

  rendered().setLocale("en");
  // Provider harus dirender ulang sendiri setelah setLocale.
  assert.equal(rendered().locale, "en");
  assert.equal(rendered().t("status.noData"), "No data");
  assert.equal(storage.data.get("esniffer.locale"), "en");
  assert.equal(document.documentElement.lang, "en");
});

test("bahasa tersimpan dipakai lagi", () => {
  const { value, document } = mountProvider(
    memoryStorage({ "esniffer.locale": "en" }),
  );
  assert.equal(value().locale, "en");
  assert.equal(document.documentElement.lang, "en");
});

test("tanpa localStorage, bahasa tetap bisa diganti", () => {
  const blocked = () => {
    throw new Error("SecurityError");
  };
  const { value, rendered } = mountProvider({ getItem: blocked, setItem: blocked });
  assert.equal(value().locale, "id");
  rendered().setLocale("en");
  assert.equal(rendered().locale, "en");
});

test("galat waktu selesai di masa depan diterjemahkan ke Inggris", () => {
  assert.equal(
    errorText("en", "Waktu selesai tahap tidak boleh di masa depan"),
    "The stage end time cannot be in the future.",
  );
});

test("galat auto-selesai sebelum durasi habis diterjemahkan ke Inggris", () => {
  assert.equal(
    errorText("en", "Durasi tahap belum habis; belum bisa diselesaikan otomatis"),
    "The stage duration has not ended yet, so it cannot be completed automatically.",
  );
});
