import assert from "node:assert/strict";
import test from "node:test";
import {
  applyThemeAttribute,
  THEME_ATTRIBUTE,
  THEME_BOOT_SCRIPT,
} from "../../../../../src/components/shell/dashboard/theme-boot.ts";

function fakeRoot() {
  const attrs = new Map<string, string>();
  return {
    attrs,
    setAttribute: (n: string, v: string) => void attrs.set(n, v),
    removeAttribute: (n: string) => void attrs.delete(n),
  };
}

/** Menjalankan skrip pra-paint dengan localStorage dan document tiruan. */
function boot(getItem: (key: string) => string | null) {
  const root = fakeRoot();
  new Function("localStorage", "document", THEME_BOOT_SCRIPT)(
    { getItem },
    { documentElement: root },
  );
  return root.attrs.get(THEME_ATTRIBUTE) ?? null;
}

test("skrip pra-paint: tema gelap tersimpan → atribut dark", () => {
  assert.equal(boot((key) => (key === "esniffer.theme" ? "dark" : null)), "dark");
});

test("skrip pra-paint: terang, kosong, atau nilai lain → tanpa atribut", () => {
  assert.equal(boot(() => "light"), null);
  assert.equal(boot(() => null), null);
  assert.equal(boot(() => "<script>alert(1)</script>"), null);
});

test("skrip pra-paint: localStorage diblokir tidak melempar galat", () => {
  assert.equal(
    boot(() => {
      throw new Error("SecurityError");
    }),
    null,
  );
});

test("skrip pra-paint berupa teks tetap tanpa penutup tag", () => {
  assert.doesNotMatch(THEME_BOOT_SCRIPT, /<\/script/i);
});

test("applyThemeAttribute menulis dan menghapus atribut", () => {
  const root = fakeRoot();
  applyThemeAttribute(root, "dark");
  assert.equal(root.attrs.get(THEME_ATTRIBUTE), "dark");
  applyThemeAttribute(root, "light");
  assert.equal(root.attrs.has(THEME_ATTRIBUTE), false);
});
