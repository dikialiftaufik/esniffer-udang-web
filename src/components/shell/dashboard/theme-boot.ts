/**
 * Tema dashboard v2 di DOM: atribut `data-v2-theme="dark"` pada `<html>`;
 * tanpa atribut = terang. `theme.css` memilih token dari atribut ini.
 *
 * `THEME_BOOT_SCRIPT` dijalankan di `<head>` layout root sebelum halaman
 * dilukis, jadi pengguna tema gelap tidak melihat kilatan terang sebelum
 * hidrasi. Skrip berupa teks tetap (tanpa masukan pengguna), hanya membaca
 * `localStorage` di dalam try/catch, dan hanya mengubah atribut `<html>` yang
 * sudah ber-`suppressHydrationWarning`, sehingga hidrasi React tidak terganggu.
 */

export const THEME_STORAGE_KEY = "esniffer.theme";
export const THEME_ATTRIBUTE = "data-v2-theme";

export const THEME_BOOT_SCRIPT = `(function(){try{if(localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)})===${JSON.stringify("dark")})document.documentElement.setAttribute(${JSON.stringify(
  THEME_ATTRIBUTE,
)},${JSON.stringify("dark")})}catch(e){}})();`;

/** Menulis tema ke `<html>`; dipanggil saat tema diganti dan setelah mount. */
export function applyThemeAttribute(root: { setAttribute(n: string, v: string): void; removeAttribute(n: string): void }, theme: "light" | "dark") {
  if (theme === "dark") root.setAttribute(THEME_ATTRIBUTE, "dark");
  else root.removeAttribute(THEME_ATTRIBUTE);
}
