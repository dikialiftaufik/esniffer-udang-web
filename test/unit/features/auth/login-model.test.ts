import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_REDIRECT,
  loginErrorMessage,
  safeRedirectPath,
} from "../../../../src/features/auth/model/login.ts";

describe("safeRedirectPath", () => {
  it("menolak tujuan di luar aplikasi dan kembali ke dashboard", () => {
    for (const bad of [
      null,
      "",
      "https://evil.test",
      "//evil.test",
      "/\\evil.test",
      "/\t/evil.test",
      "javascript:alert(1)",
      "/login",
      "/login?redirect=/x",
      "/.//evil.test",
      "/%2e//evil.test",
      "/a/..//evil.test",
      "/./login",
    ]) {
      assert.equal(safeRedirectPath(bad), DEFAULT_REDIRECT, String(bad));
    }
  });

  it("mempertahankan path internal beserta query", () => {
    assert.equal(safeRedirectPath("/batches?page=2"), "/batches?page=2");
  });
});

describe("loginErrorMessage", () => {
  it("menerjemahkan pesan server", () => {
    assert.equal(
      loginErrorMessage(new Error("Invalid email or password")),
      "Email atau kata sandi salah.",
    );
    assert.equal(
      loginErrorMessage(
        new Error("Account is temporarily locked. Please try again later."),
      ),
      "Akun dikunci sementara. Coba lagi nanti (paling lama 15 menit).",
    );
  });

  it("menjelaskan kegagalan koneksi", () => {
    const offline =
      "Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.";
    assert.equal(loginErrorMessage(new TypeError("Failed to fetch")), offline);
    assert.equal(loginErrorMessage(new SyntaxError("x")), offline);
  });

  it("memberi pesan umum untuk kegagalan lain", () => {
    assert.equal(loginErrorMessage("??"), "Login gagal. Coba lagi.");
  });
});
