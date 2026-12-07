export const DEFAULT_REDIRECT = "/chamber/CH-01";

/**
 * Nilai `?redirect=` berasal dari URL, jadi bisa dibuat siapa saja. Hanya path
 * internal yang diteruskan. Path di-resolve dulu seperti browser melakukannya,
 * sehingga `//host`, `/\host`, `/.//host`, dan `/%2e//host` tidak lolos.
 */
export function safeRedirectPath(value: string | null): string {
  if (!value || !/^\/[^\u0000-\u001f\u007f\\]*$/.test(value)) {
    return DEFAULT_REDIRECT;
  }
  const base = "http://esniffer.invalid";
  let url: URL;
  try {
    url = new URL(value, base);
  } catch {
    return DEFAULT_REDIRECT;
  }
  if (url.origin !== base || url.pathname.startsWith("//")) {
    return DEFAULT_REDIRECT;
  }
  // Kembali ke /login setelah berhasil masuk hanya memutar di tempat.
  if (/^\/login(?:\/|$)/.test(url.pathname)) return DEFAULT_REDIRECT;
  return url.pathname + url.search + url.hash;
}

/** Pesan API berbahasa Inggris diterjemahkan untuk ditampilkan di form. */
export function loginErrorMessage(error: unknown): string {
  // fetch gagal (TypeError) atau respons bukan JSON (SyntaxError).
  if (error instanceof TypeError || error instanceof SyntaxError) {
    return "Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.";
  }
  const message = error instanceof Error ? error.message : "";
  if (message === "Invalid email or password") {
    return "Email atau kata sandi salah.";
  }
  if (message.startsWith("Account is temporarily locked")) {
    return "Akun dikunci sementara. Coba lagi nanti (paling lama 15 menit).";
  }
  return "Login gagal. Coba lagi.";
}
